/* Controle Fiscal Engenharia: interface, armazenamento e leitura dos documentos.
   Dois modos, escolhidos sozinhos:
   - Claude (artifact em claude.ai): leitura pelo Claude da sua conta, dados no banco do artifact, arquivos nos assets.
   - Navegador (GitHub Pages / SharePoint / arquivo local): leitura pela API da Anthropic com a sua chave,
     dados e arquivos no IndexedDB do navegador. */
{
const $ = s => document.querySelector(s);
const F = window.Fiscal;
const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// iniciais do favorecido (duas primeiras palavras): "Maria Souza Lima" -> "MS"
const sigla = () => String(config.favorecido || '').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase();
function mostrarSigla() { const s = sigla(); $('#sigla').textContent = s ? '- ' + s : ''; document.title = 'Controle Fiscal' + (s ? ' - ' + s : ''); }
const fmtData = iso => iso ? iso.split('-').reverse().join('/') : '';
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const TIPOS = { NF: 'NF', CUPOM: 'Cupom', COMPROVANTE: 'Comprovante' };
const OBS = ['Pagamento', 'Depósito', 'Outros'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let lancs = [];           // todos os lançamentos
let config = {};          // configurações do demonstrativo
let comp = F.competenciaInicial(hoje());   // competências de 2026-12 a 2027-12
let vista = 'aberto';     // 'aberto' (ainda não fechado) ou o id de um relatório fechado
let store = null, leitor = null, modoApi = false, consulta = false;
let sessao = null, liberado = false;        // usuário que entrou com login e senha

function toast(msg, ms = 3500) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms);
}
function aviso(msg, info) { const a = $('#aviso'); a.textContent = msg || ''; a.hidden = !msg; a.classList.toggle('info', !!info); }

/* ---------------- Armazenamento ---------------- */

function storeClaude(db, assets) {
  const col = db.collection('lancamentos');
  return {
    nome: 'claude',
    iniciar(onDados) {
      const t = setTimeout(() => aviso('Os dados ainda não carregaram. Verifique a conexão.'), 10000);
      col.onSnapshot(s => {
        if (!s.metadata.fromCache) { clearTimeout(t); aviso(''); }
        onDados(s.docs.map(d => Object.assign({ id: d.id }, d.data())));
      }, e => { clearTimeout(t); aviso('Não foi possível ler os lançamentos (' + e.code + ').'); });
    },
    async add(l) { const { id, ...r } = l; await col.doc(id).set(r); },
    async update(id, patch) { await col.doc(id).update(patch); },
    async remove(id) { await col.doc(id).delete(); },
    async lerConfig() { const s = await db.doc('config/geral').get(); return s.exists ? Object.assign({}, s.data()) : {}; },
    async gravarConfig(c) { const { apikey, ...r } = c; await db.doc('config/geral').set(r); },
    // acesso/usuarios: só o dono lê e grava (regra do banco); guarda o hash da senha, nunca a senha
    async lerAcesso() {
      const s = await db.doc('acesso/usuarios').get();
      if (!s.exists && s.metadata && s.metadata.fromCache) throw { code: 'offline' };
      return s.exists ? (s.data().usuarios || []).slice() : [];
    },
    async gravarAcesso(usuarios) { await db.doc('acesso/usuarios').set({ usuarios }); },
    async salvarArquivo(file) {
      if (!assets) return null;
      const a = await assets.upload(file);
      return { id: a.id, nome: file.name, mime: file.type };
    },
    async urlArquivo(arq) { return arq && arq.id ? '/_blob/' + arq.id : null; },
    async lerArquivo(arq) { if (!arq || !arq.id) return null; const r = await fetch('/_blob/' + arq.id); return r.ok ? r.blob() : null; },
  };
}

function storeLocal() {
  let dbp = null;
  const abrir = () => dbp || (dbp = new Promise((ok, err) => {
    const r = indexedDB.open('controle-fiscal', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('lancamentos', { keyPath: 'id' }); r.result.createObjectStore('arquivos', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
  }));
  const tx = async (loja, modo, fn) => {
    const db = await abrir();
    return new Promise((ok, err) => {
      const t = db.transaction(loja, modo), s = t.objectStore(loja), r = fn(s);
      t.oncomplete = () => ok(r && r.result); t.onerror = () => err(t.error);
    });
  };
  let notificar = () => {};
  const recarregar = async () => notificar(await tx('lancamentos', 'readonly', s => s.getAll()) || []);
  const urls = {};
  return {
    nome: 'local',
    iniciar(onDados) { notificar = onDados; recarregar().catch(e => aviso('Este navegador não permite salvar dados (' + e.message + ').')); },
    async add(l) { await tx('lancamentos', 'readwrite', s => s.put(l)); await recarregar(); },
    async update(id, patch) {
      const atual = await tx('lancamentos', 'readonly', s => s.get(id));
      await tx('lancamentos', 'readwrite', s => s.put(Object.assign({}, atual, patch))); await recarregar();
    },
    async remove(id) {
      const atual = await tx('lancamentos', 'readonly', s => s.get(id));
      await tx('lancamentos', 'readwrite', s => s.delete(id));
      if (atual && atual.arquivo) await tx('arquivos', 'readwrite', s => s.delete(atual.arquivo.id));
      await recarregar();
    },
    async lerConfig() { try { return JSON.parse(localStorage.getItem('cf.config') || '{}'); } catch (e) { return {}; } },
    async gravarConfig(c) { localStorage.setItem('cf.config', JSON.stringify(c)); },
    async lerAcesso() { try { return JSON.parse(localStorage.getItem('cf.acesso') || '[]'); } catch (e) { return []; } },
    async gravarAcesso(usuarios) { localStorage.setItem('cf.acesso', JSON.stringify(usuarios)); },
    async salvarArquivo(file) {
      const id = uid();
      await tx('arquivos', 'readwrite', s => s.put({ id, blob: file, nome: file.name, mime: file.type }));
      return { id, nome: file.name, mime: file.type };
    },
    async lerArquivo(arq) { if (!arq) return null; const r = await tx('arquivos', 'readonly', s => s.get(arq.id)); return r ? r.blob : null; },
    async urlArquivo(arq) {
      if (!arq) return null;
      if (urls[arq.id]) return urls[arq.id];
      const r = await tx('arquivos', 'readonly', s => s.get(arq.id));
      return r ? (urls[arq.id] = URL.createObjectURL(r.blob)) : null;
    },
  };
}

/* ---------------- Preparação das imagens ---------------- */

const canvasDe = (fonte, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(fonte, 0, 0, w, h); return c; };
const recorte = (c, y, h) => { const r = document.createElement('canvas'); r.width = c.width; r.height = h; r.getContext('2d').drawImage(c, 0, y, c.width, h, 0, 0, c.width, h); return r; };
const blobDe = c => new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));

function lerQrCanvas(c) {
  if (!window.jsQR) return null;
  const tentar = (cv) => {
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, cv.width, cv.height);
    const r = window.jsQR(d.data, cv.width, cv.height, { inversionAttempts: 'attemptBoth' });
    return r && r.data;
  };
  // imagem inteira reduzida, depois o terço inferior (onde fica o QR do cupom) em resolução maior
  const esc = Math.min(1, 1400 / Math.max(c.width, c.height));
  let q = tentar(canvasDe(c, Math.round(c.width * esc), Math.round(c.height * esc)));
  if (!q) { const y = Math.round(c.height * 0.55); q = tentar(recorte(c, y, c.height - y)); }
  return q ? F.lerQr(q) : null;
}

async function prepararImagem(file, maxImgs) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const esc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = canvasDe(bmp, Math.round(bmp.width * esc), Math.round(bmp.height * esc));
  const imagens = [await blobDe(c)];
  // cupom comprido: envia também as metades ampliadas para o texto pequeno não se perder
  if (c.height / c.width > 1.7 && maxImgs >= 3) {
    const meio = Math.round(c.height * 0.55);
    imagens.push(await blobDe(recorte(c, 0, meio)), await blobDe(recorte(c, c.height - meio, meio)));
  }
  return { imagens, qr: lerQrCanvas(c), miniatura: URL.createObjectURL(file) };
}

async function prepararPdf(file, maxImgs) {
  const pdfjs = window.pdfjsLib;
  pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const imagens = []; let texto = '', qr = null, miniatura = null;
  for (let p = 1; p <= Math.min(pdf.numPages, Math.max(1, Math.min(3, maxImgs))); p++) {
    const pg = await pdf.getPage(p);
    const tc = await pg.getTextContent();
    texto += tc.items.map(i => i.str).join(' ') + '\n';
    const v1 = pg.getViewport({ scale: 1 });
    const vp = pg.getViewport({ scale: Math.min(2.5, 1800 / v1.width) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    imagens.push(await blobDe(c));
    if (!qr) qr = lerQrCanvas(c);
    if (!miniatura) miniatura = c.toDataURL('image/jpeg', 0.6);
  }
  if (!qr) { const k = F.acharChave(texto); if (k) qr = { chave: k }; }
  return { imagens, qr, texto, miniatura };
}

/* ---------------- Leitura (Claude) ---------------- */

function leitorClaude(sample, limites) {
  return {
    maxImgs: (limites && limites.images && limites.images.maxCount) || 1,
    async ler(prep) {
      const txt = F.instrucoes({ qr: prep.qr, textoPdf: prep.texto });
      return sample.json(txt, { images: prep.imagens.slice(0, this.maxImgs), modelTier: 'default', cache: false });
    },
  };
}

let sdk = null;
function leitorApi() {
  return {
    maxImgs: 4,
    async ler(prep, file) {
      let chave = ''; try { chave = (localStorage.getItem('cf.apikey') || '').trim(); } catch (e) { /* sem armazenamento */ }
      if (!chave) throw { code: 'sem_chave', message: 'Informe a chave da API em Configurações.' };
      if (!sdk) sdk = (await import('../vendor/anthropic-sdk.mjs')).default;
      const client = new sdk({ apiKey: chave, dangerouslyAllowBrowser: true });
      const b64 = async blob => { const s = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < s.length; i += 0x8000) t += String.fromCharCode.apply(null, s.subarray(i, i + 0x8000)); return btoa(t); };
      const conteudo = [];
      if (file.type === 'application/pdf') {
        conteudo.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await b64(file) } });
      } else {
        for (const img of prep.imagens) conteudo.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(img) } });
      }
      conteudo.push({ type: 'text', text: F.instrucoes({ qr: prep.qr, textoPdf: prep.texto }) });
      const resp = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 4000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: F.ESQUEMA } },
        messages: [{ role: 'user', content: conteudo }],
      });
      if (resp.stop_reason === 'refusal') throw { code: 'refused', message: 'O modelo recusou ler este arquivo.' };
      const txt = resp.content.filter(b => b.type === 'text').map(b => b.text).join('');
      return JSON.parse(txt);
    },
  };
}

/* ---------------- Leitura gratuita (sem Claude, sem chave) ----------------
   PDF: usa o texto do próprio arquivo. Foto: QR code primeiro; se faltar data ou
   valor, lê o texto da foto com OCR (Tesseract) aqui no navegador, sem enviar nada.
   O que vier do OCR ou do texto é marcado "conferir": o usuário confirma antes de salvar. */

let ocr = null;
function abrirOcr() {
  if (!ocr) {
    const url = p => new URL(p, location.href).href;
    ocr = window.Tesseract.createWorker('por', 1, {
      workerPath: url('vendor/tesseract/worker.min.js'),
      corePath: url('vendor/tesseract/core'),
      langPath: url('vendor/tesseract/lang'),
      gzip: true,
    }).catch(e => { ocr = null; throw e; });
  }
  return ocr;
}

// cinza, contraste e largura boa para o OCR (cupom fotografado costuma ter letra miúda)
async function imagemOcr(blob) {
  const bmp = await createImageBitmap(blob);
  const esc = Math.min(2600 / Math.max(bmp.width, bmp.height), Math.max(1, 1700 / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * esc); c.height = Math.round(bmp.height * esc);
  const ctx = c.getContext('2d');
  ctx.filter = 'grayscale(1) contrast(1.5)';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

function leitorLocal() {
  return {
    gratuito: true,
    maxImgs: 1,
    async ler(prep) {
      const qr = prep.qr || {};
      if (qr.data && qr.valor) return { legivel: true };      // o QR já trouxe tudo
      let texto = prep.texto || '';
      if (texto.replace(/\s/g, '').length < 40 && prep.imagens && prep.imagens[0]) {
        if (!window.Tesseract) throw { code: 'sem_ocr' };
        const w = await abrirOcr();
        const r = await w.recognize(await imagemOcr(prep.imagens[0]));
        texto = r.data.text || '';
      }
      const l = F.lerTexto(texto);
      if (!l.legivel) l.observacao = 'Não consegui ler este documento: preencha a data e o valor.';
      return l;
    },
  };
}

const motivoApi = e => e.status === 401 ? 'chave inválida' : e.status === 402 || /credit|billing/i.test(e.message || '') ? 'sem crédito na conta' :
  e.status === 429 ? 'limite de uso' : String(e.message || e.code || 'erro').slice(0, 80);

// com chave da API: leitura completa; sem chave (ou se a API falhar): leitura gratuita
function leitorAuto() {
  const api = leitorApi(), gratis = leitorLocal();
  const temChave = () => { try { return !!(localStorage.getItem('cf.apikey') || '').trim(); } catch (e) { return false; } };
  return {
    get gratuito() { return !temChave(); },
    get maxImgs() { return temChave() ? api.maxImgs : gratis.maxImgs; },
    async ler(prep, file) {
      if (!temChave()) return gratis.ler(prep, file);
      try { return await api.ler(prep, file); }
      catch (e) {
        const l = await gratis.ler(prep, file);
        l.gratuito = true;
        l.observacao = [l.observacao, 'A leitura pela API falhou (' + motivoApi(e) + '); usei a leitura gratuita.'].filter(Boolean).join(' ');
        return l;
      }
    },
  };
}

/* ---------------- Fila de documentos ---------------- */

const fila = [];
const CODIGOS = {
  not_granted: 'Você não permitiu que esta página use o Claude. Recarregue e permita para ler os documentos.',
  rate_limited: 'Limite de uso do Claude atingido. Tente de novo em alguns minutos.',
  image_rejected: 'A imagem não pôde ser enviada (formato ou tamanho). Tente outra foto.',
  invalid_json: 'A leitura veio incompleta. Use "Ler de novo".',
  sem_chave: 'Informe a chave da API em Configurações.',
  sem_ocr: 'O leitor gratuito não carregou. Recarregue a página.',
};

function adicionarArquivos(files) {
  for (const f of files) {
    if (!/^image\/(jpeg|png|webp)$|^application\/pdf$/.test(f.type)) { toast(`${f.name}: use foto JPG, PNG ou PDF.`); continue; }
    const item = { id: uid(), file: f, estado: 'fila', dados: null, desc: '', erro: '' };
    fila.push(item);
    desenharItem(item);
  }
  processar();
}

let ativos = 0;
async function processar() {
  while (ativos < 2) {
    const item = fila.find(i => i.estado === 'fila');
    if (!item) return;
    ativos++; item.estado = 'lendo'; desenharItem(item);
    try {
      const pdf = item.file.type === 'application/pdf';
      const maxImgs = leitor ? leitor.maxImgs : 1;
      item.prep = item.prep || (pdf ? await prepararPdf(item.file, maxImgs) : await prepararImagem(item.file, maxImgs));
      desenharItem(item);
      let leitura = null;
      const gratis = !!(leitor && leitor.gratuito);
      if (leitor) leitura = await leitor.ler(item.prep, item.file);
      item.dados = F.consolidar(leitura, item.prep.qr);
      // leitura gratuita (texto/OCR) pode errar: a data e o valor vêm preenchidos, mas para conferir
      const qr = item.prep.qr || {};
      if (gratis || (leitura && leitura.gratuito)) item.dados.conferir = { data: !qr.data && !!item.dados.data_aquisicao, valor: !qr.valor && item.dados.valor != null };
      if (!leitor) item.dados.observacao = 'Leitura automática indisponível: preencha os campos.';
      item.dup = F.duplicado(lancs, item.dados);
      item.estado = 'pronto';
    } catch (e) {
      item.estado = 'erro';
      item.erro = CODIGOS[e && e.code] || ('Não foi possível ler o arquivo' + (e && e.message ? ': ' + e.message : '.'));
      if (e && e.code === 'not_granted') leitor = null;
    }
    ativos--; desenharItem(item);
  }
}

function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
    else if (k === 'class') e.className = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f.nodeType ? f : String(f));
  return e;
}

function campo(rotulo, valor, faltando) {
  return el('div', { class: 'campo' + (faltando ? ' falta' : '') }, el('small', {}, rotulo), el('b', {}, valor));
}

function desenharItem(item) {
  let card = document.getElementById('q' + item.id);
  if (item.estado === 'salvo') { if (card) card.remove(); return; }
  const foco = card && card.contains(document.activeElement) ? document.activeElement.name : null;
  const novo = el('article', { class: 'doc' + (item.estado === 'pronto' ? ' pronto' : item.estado === 'erro' ? ' erro' : ''), id: 'q' + item.id });
  const th = el('div', { class: 'thumb' });
  if (item.prep && item.prep.miniatura) th.append(el('img', { src: item.prep.miniatura, alt: '' }));
  else th.append(item.file.type === 'application/pdf' ? 'PDF' : 'FOTO');
  const corpo = el('div', {});
  const nome = el('b', {}, item.file.name);
  if (item.estado === 'fila' || item.estado === 'lendo') {
    corpo.append(el('div', { class: 'st' }, el('span', { class: 'spin' }), nome, item.estado === 'fila' ? 'aguardando…' : 'lendo o documento…'));
  } else if (item.estado === 'erro') {
    corpo.append(el('div', { class: 'st' }, nome), el('p', { class: 'err' }, item.erro),
      el('div', { class: 'rod', style: 'justify-content:flex-start' },
        el('button', { type: 'button', on: { click: () => { item.estado = 'fila'; item.erro = ''; desenharItem(item); processar(); } } }, 'Ler de novo'),
        el('button', { type: 'button', on: { click: () => { item.estado = 'pronto'; item.dados = F.consolidar(null, item.prep && item.prep.qr); desenharItem(item); } } }, 'Preencher à mão'),
        el('button', { type: 'button', on: { click: () => { item.estado = 'salvo'; desenharItem(item); } } }, 'Descartar')));
  } else {
    const d = item.dados;
    const nomeTipo = TIPOS[d.tipo] || 'Cupom';
    const num = d.tipo === 'NF' ? (d.numero_nf || 'nº não lido') : 'nº ' + F.proximoNumero(lancs, comp, d.tipo);
    corpo.append(el('div', { class: 'st' }, nome));
    // o que foi lido do documento: data de emissão e valor em destaque
    const conf = d.conferir || {};
    if (!(conf.data && conf.valor)) corpo.append(el('div', { class: 'lido' },
      campo('Data de emissão', d.data_aquisicao ? fmtData(d.data_aquisicao) : 'não lida', !d.data_aquisicao),
      campo('Valor', d.valor != null ? brl(d.valor) : 'não lido', d.valor == null)));
    if (conf.data || conf.valor) corpo.append(el('p', { class: 'aviso' }, 'Leitura gratuita: confira a data e o valor com o documento e corrija se precisar.'));
    corpo.append(el('p', { class: 'meta' }, [nomeTipo + ' ' + num, d.modelo && d.modelo !== nomeTipo ? d.modelo : '', d.fornecedor].filter(Boolean).join(' · ')));
    // só pede o que a leitura não conseguiu
    const extra = el('div', { class: 'g2' });
    if (!d.data_aquisicao || conf.data) extra.append(el('label', {}, 'Data de emissão', el('input', { type: 'date', name: 'data', value: d.data_aquisicao || undefined, on: { change: e => { d.data_aquisicao = e.target.value || null; } } })));
    if (d.valor == null || conf.valor) extra.append(el('label', {}, 'Valor (R$)', el('input', { name: 'valor', inputmode: 'decimal', value: d.valor != null ? String(d.valor.toFixed(2)).replace('.', ',') : undefined, on: { change: e => { d.valor = F.numero(e.target.value); } } })));
    if (d.tipo === 'NF' && !d.numero_nf) extra.append(el('label', {}, 'Nº da nota', el('input', { name: 'nnf', on: { change: e => { d.numero_nf = e.target.value.trim() || null; } } })));
    if (extra.childElementCount) corpo.append(extra);
    // único campo do usuário: a observação (pagamento, depósito ou outros)
    const inp = el('input', { name: 'desc', placeholder: 'Observação: do que é este pagamento?', value: item.desc, 'aria-label': 'Observação',
      on: { input: e => { item.desc = e.target.value; }, keydown: e => { if (e.key === 'Enter') { e.preventDefault(); salvarItem(item); } } } });
    const rapidos = el('div', { class: 'rapidos' });
    const marcar = () => rapidos.querySelectorAll('.chip').forEach(c => { const on = item.desc.startsWith(c.textContent); c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    const usar = t => {
      const resto = item.desc.replace(/^(Pagamento|Depósito|Outros)( - )?/, '');
      item.desc = t + ' - ' + resto;   // o que for digitado depois fica separado: "Pagamento - material" 
      inp.value = item.desc; marcar(); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    OBS.forEach(t => rapidos.append(el('button', { type: 'button', class: 'chip', on: { click: () => usar(t) } }, t)));
    inp.addEventListener('input', marcar);
    marcar();
    corpo.append(rapidos);
    corpo.append(el('div', { class: 'desc' }, inp,
      el('button', { type: 'button', class: 'pri', on: { click: () => salvarItem(item) } }, item.dup ? 'Salvar mesmo assim' : 'Salvar')));
    if (item.dup) corpo.append(el('p', { class: 'aviso' }, `Parece repetido: já existe ${TIPOS[item.dup.tipo] || 'Cupom'} ${item.dup.numero} de ${fmtData(item.dup.data_aquisicao)} (${brl(item.dup.valor)}).`));
    if (d.observacao) corpo.append(el('p', { class: 'aviso' }, d.observacao));
    if (item.erro) corpo.append(el('p', { class: 'err' }, item.erro));
  }
  novo.append(th, corpo);
  if (card) card.replaceWith(novo); else $('#fila').append(novo);
  const alvo = foco ? novo.querySelector(`[name="${foco}"]`) : (item.estado === 'pronto' && !document.querySelector('.doc input:focus') ? novo.querySelector('input[name=data],input[name=valor],input[name=desc]') : null);
  if (alvo) { alvo.focus({ preventScroll: !foco }); if (alvo.name === 'desc') alvo.setSelectionRange(alvo.value.length, alvo.value.length); }
}

async function salvarItem(item) {
  const d = item.dados;
  item.desc = item.desc.replace(/\s*-\s*$/, '');   // só o chip escolhido: "Pagamento - " vira "Pagamento"
  if (!item.desc.trim()) { item.erro = 'Escolha Pagamento, Depósito ou Outros, ou escreva a observação.'; desenharItem(item); return; }
  item.erro = '';
  const l = {
    id: uid(),
    comp,
    tipo: d.tipo,
    numero: d.tipo === 'NF' ? (d.numero_nf || '') : F.proximoNumero(lancs, comp, d.tipo),
    data_aquisicao: d.data_aquisicao,
    data_lancamento: hoje(),
    descricao: item.desc.trim(),
    valor: d.valor,
    fornecedor: d.fornecedor || '',
    cnpj: d.cnpj || '',
    chave: d.chave || '',
    modelo: d.modelo || '',
    criado_em: new Date().toISOString(),
    fechamento: null,
    arquivo: null,
  };
  item.estado = 'salvando';
  try {
    try { l.arquivo = await store.salvarArquivo(item.file); }
    catch (e) { toast('O arquivo original não pôde ser guardado; o lançamento foi salvo mesmo assim.'); }
    await store.add(l);
    item.estado = 'salvo'; desenharItem(item);
    if (vista !== 'aberto') { vista = 'aberto'; desenharTabela(); }
    toast(`${TIPOS[l.tipo] || 'Cupom'} ${l.numero} salvo · ${fmtData(l.data_aquisicao)} · ${brl(l.valor)}`);
    const prox = document.querySelector('.doc.pronto input[name=desc]'); if (prox) prox.focus();
  } catch (e) {
    item.estado = 'pronto'; item.erro = 'Não foi possível salvar (' + (e.code || e.message || e) + ').'; desenharItem(item);
  }
}

/* ---------------- Tabela e resumo ---------------- */

const ordenar = arr => arr.sort((a, b) =>
  (a.data_aquisicao || '9').localeCompare(b.data_aquisicao || '9') || (a.criado_em || '').localeCompare(b.criado_em || ''));
const fechamentos = () => (config.fechamentos || []);
const doComp = () => fechamentos().filter(f => f.comp === comp);
const relatorio = id => fechamentos().find(f => f.id === id) || null;
const ultimoFechamento = () => fechamentos()[fechamentos().length - 1] || null;
const emAberto = () => ordenar(lancs.filter(l => l.comp === comp && !l.fechamento));
const daVista = () => vista === 'aberto' ? emAberto() : ordenar(lancs.filter(l => l.fechamento === vista));
const somar = itens => Math.round(itens.reduce((s, l) => s + (Number(l.valor) || 0), 0) * 100) / 100;

// número sugerido para o próximo relatório; o usuário pode mudar no fechamento ou em Configurações
function numeroSugerido() {
  const ano = comp.slice(0, 4);
  let n = config.proximo_numero;
  if (!n) { const u = ultimoFechamento(); n = u ? F.proximoRelatorio(u.numero, comp) : ((config.numeros || {})[comp] || ''); }
  const m = String(n || '').match(/\/(\d{4})$/);
  if (!n || (m && m[1] < ano)) return F.proximoRelatorio(m ? n : '', comp);
  return n;
}

function desenharVistas() {
  const sel = $('#vista'); sel.textContent = '';
  const nAberto = emAberto().length;
  sel.append(el('option', { value: 'aberto' }, `Em aberto (${nAberto})`));
  for (const f of doComp()) sel.append(el('option', { value: f.id }, `Relatório ${f.numero} · fechado em ${fmtData(f.fechado_em)} (${f.qtd})`));
  if (vista !== 'aberto' && !doComp().some(f => f.id === vista)) vista = 'aberto';
  sel.value = vista;
}

function desenharTabela() {
  if (!liberado) return;
  desenharVistas();
  const itens = daVista();
  const total = somar(itens);
  const [a, m] = comp.split('-');
  const rel = relatorio(vista);
  $('#tTit').textContent = rel ? `Relatório ${rel.numero} · ${MESES[Number(m) - 1]} de ${a}` : `Em aberto · ${MESES[Number(m) - 1]} de ${a}`;
  $('#relInfo').textContent = rel ? `Fechado em ${fmtData(rel.fechado_em)}. Os lançamentos deste relatório não podem ser alterados.` : (doComp().length ? `${doComp().length} relatório(s) já fechado(s) nesta competência.` : '');
  $('#bFechar').hidden = consulta || !!rel || !itens.length;
  $('#bRenum').hidden = consulta || !!rel;
  const ult = ultimoFechamento();
  $('#bReabrir').hidden = consulta || !rel || !ult || ult.id !== rel.id;
  $('#bReabrir').textContent = 'Reabrir relatório'; $('#bReabrir').dataset.ok = '';
  $('#kTotal').textContent = brl(total); $('#tTotal').textContent = brl(total);
  $('#kDocs').textContent = itens.length;
  $('#kCup').textContent = itens.filter(l => l.tipo !== 'NF').length;
  $('#kNf').textContent = itens.filter(l => l.tipo === 'NF').length;
  $('#kPend').textContent = itens.filter(l => !l.data_aquisicao || l.valor == null).length;
  $('#vazio').hidden = itens.length > 0;
  const corpo = $('#corpo'); corpo.textContent = '';
  for (const l of itens) {
    const link = el('td', {});
    if (l.arquivo) {
      const a2 = el('a', { href: '#', on: { click: async e => { e.preventDefault(); e.stopPropagation(); const u = await store.urlArquivo(l.arquivo); if (u) window.open(u, '_blank'); else toast('Arquivo não encontrado.'); } } }, l.arquivo.mime === 'application/pdf' ? 'PDF' : 'Foto');
      link.append(a2);
    }
    corpo.append(el('tr', { class: 'lin', tabindex: '0', on: { click: () => { if (!consulta) editar(l); }, keydown: e => { if (e.key === 'Enter' && !consulta) editar(l); } }, title: l.fechamento ? 'Relatório fechado' : null },
      el('td', { class: l.data_aquisicao ? '' : 'falta' }, l.data_aquisicao ? fmtData(l.data_aquisicao) : 'falta'),
      el('td', {}, el('span', { class: 'tag ' + (l.tipo === 'NF' ? 'nf' : 'cp') }, l.tipo === 'NF' ? 'NF' : l.tipo === 'COMPROVANTE' ? 'COMPROV.' : 'CUPOM')),
      el('td', {}, l.numero || ''),
      el('td', { class: 'd' }, l.descricao || ''),
      el('td', { class: 'v' + (l.valor == null ? ' falta' : '') }, l.valor == null ? 'falta' : brl(l.valor)),
      el('td', {}, fmtData(l.data_lancamento)),
      link));
  }
}

/* ---------------- Edição ---------------- */

let editando = null;
function editar(l) {
  if (l.fechamento) { toast('Este lançamento está em um relatório fechado. Para alterar, reabra o relatório.'); return; }
  editando = l;
  const f = $('#fEd');
  f.data_aquisicao.value = l.data_aquisicao || ''; f.tipo.value = l.tipo; f.numero.value = l.numero || '';
  f.valor.value = l.valor != null ? String(l.valor).replace('.', ',') : ''; f.descricao.value = l.descricao || '';
  f.fornecedor.value = l.fornecedor || ''; f.cnpj.value = l.cnpj || '';
  $('#edInfo').textContent = [l.modelo, l.chave ? 'Chave ' + l.chave : '', 'Lançado em ' + fmtData(l.data_lancamento)].filter(Boolean).join(' · ');
  $('#bDel').textContent = 'Excluir'; $('#bDel').dataset.ok = '';
  $('#dEd').showModal();
}
$('#fEd').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value !== 'ok') return;
  const f = e.target, l = editando; if (!l) return;
  const patch = {
    data_aquisicao: f.data_aquisicao.value || null, tipo: f.tipo.value, numero: f.numero.value.trim(),
    valor: F.numero(f.valor.value), descricao: f.descricao.value.trim(), fornecedor: f.fornecedor.value.trim(), cnpj: f.cnpj.value.replace(/\D/g, ''),
  };
  if (patch.tipo !== 'NF' && l.tipo !== patch.tipo) patch.numero = F.proximoNumero(lancs, l.comp, patch.tipo);
  try { await store.update(l.id, patch); toast('Lançamento atualizado.'); } catch (err) { toast('Não foi possível salvar (' + (err.code || err.message) + ').'); }
});
$('#bDel').addEventListener('click', async () => {
  const b = $('#bDel');
  if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Confirmar exclusão'; return; }
  $('#dEd').close();
  try { await store.remove(editando.id); toast('Lançamento excluído.'); } catch (err) { toast('Não foi possível excluir (' + (err.code || err.message) + ').'); }
});

$('#bRenum').addEventListener('click', async () => {
  let mud = 0;
  for (const tipo of ['CUPOM', 'COMPROVANTE']) {
    const fechados = lancs.filter(x => x.comp === comp && x.fechamento && x.tipo === tipo).map(x => parseInt(x.numero, 10) || 0);
    let n = fechados.length ? Math.max(...fechados) : 0;
    for (const l of emAberto().filter(x => x.tipo === tipo)) { const num = String(++n).padStart(2, '0'); if (l.numero !== num) { await store.update(l.id, { numero: num }); mud++; } }
  }
  toast(mud ? `${mud} documento(s) renumerado(s) em sequência.` : 'A numeração já está em sequência.');
});

/* ---------------- Configurações ---------------- */

$('#bConfig').addEventListener('click', () => {
  const f = $('#fCfg');
  for (const k of ['local', 'centro_custo', 'pix', 'favorecido', 'banco', 'cpf', 'solicitante', 'aprovacao']) f[k].value = config[k] || '';
  f.saldo.value = config.saldo != null ? String(config.saldo).replace('.', ',') : '';
  f.numero.value = numeroSugerido();
  try { f.apikey.value = localStorage.getItem('cf.apikey') || ''; } catch (e) { f.apikey.value = ''; }
  $('#cfgChave').hidden = !modoApi;
  $('#dCfg').showModal();
});
$('#fCfg').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value !== 'ok') return;
  const f = e.target;
  const c = Object.assign({}, config);
  for (const k of ['local', 'centro_custo', 'pix', 'favorecido', 'banco', 'cpf', 'solicitante', 'aprovacao']) c[k] = f[k].value.trim();
  c.saldo = F.numero(f.saldo.value) || 0;
  c.proximo_numero = f.numero.value.trim();
  if (modoApi) { try { localStorage.setItem('cf.apikey', f.apikey.value.trim()); } catch (err) { /* sem armazenamento */ } }
  try { await store.gravarConfig(c); config = c; mostrarSigla(); toast('Configurações salvas.'); } catch (err) { toast('Não foi possível salvar (' + (err.code || err.message) + ').'); }
});

/* ---------------- Exportação ---------------- */

async function baixar(nome, blob) {
  const dl = window.claude && await window.claude.use('downloads');
  if (dl) {
    try { await dl.save({ filename: nome, data: blob }); return true; }
    catch (e) { if (e.code === 'declined') return false; if (e.code === 'host_unavailable') { toast('Este app não salva arquivos. Abra no navegador ou no computador.'); return false; } }
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove();
  return true;
}

const limpar = t => t.replace(/[\\/:*?"<>|]/g, '-');
// rel: relatório fechado (usa o número e a data dele); sem rel: prévia do que está em aberto
function nomeBase(rel) {
  const [a, m] = (rel ? rel.comp : comp).split('-');
  const cc = String(config.centro_custo || '').padStart(3, '0');
  const numero = rel ? rel.numero : numeroSugerido();
  return { a, mes: MESES[Number(m) - 1], cc, numero, rotulo: numero ? 'Nº ' + numero.replace('/', '-') + ' ' : '' };
}

async function gerarExcel(itens, rel) {
  const { a, mes, cc, numero, rotulo } = nomeBase(rel);
  const dados = Object.assign({}, config, { sigla: sigla(), numero, emissao: rel ? rel.fechado_em : hoje(), lancamentos: itens });
  const buf = await window.preencherDemonstrativo(window.ExcelJS, window.MODELO_DEMONSTRATIVO, dados);
  const nome = limpar(`Demonstrativo de despesas ${rotulo}- ${config.favorecido || 'sem nome'} CR - ${cc} ${mes} ${a}${rel ? '' : ' (prévia)'}.xlsx`);
  return { nome, dados: new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) };
}

function verificar() {
  const itens = daVista();
  if (!itens.length) { toast(vista === 'aberto' ? 'Não há lançamentos em aberto nesta competência.' : 'Este relatório não tem lançamentos.'); return null; }
  return { itens, rel: relatorio(vista), pend: itens.filter(l => !l.data_aquisicao || l.valor == null).length };
}

$('#bExport').addEventListener('click', async () => {
  const v = verificar(); if (!v) return;
  const b = $('#bExport'); b.disabled = true; b.textContent = 'Gerando…';
  try {
    const x = await gerarExcel(v.itens, v.rel);
    if (await baixar(x.nome, x.dados)) toast(v.pend ? `Excel gerado. Atenção: ${v.pend} lançamento(s) sem data ou valor.` : 'Excel gerado.', 5000);
  } catch (e) { toast('Erro ao gerar o Excel: ' + (e.message || e.code || e)); }
  b.disabled = false; b.textContent = 'Gerar Excel';
});

/* Pacote para a sede: planilha + documentos renomeados pela linha do demonstrativo + índice */
async function gerarPacote(v) {
  const b = $('#bZip'); b.disabled = true; b.textContent = 'Preparando…';
  try {
    const { a, mes, cc, rotulo } = nomeBase(v.rel);
    const excel = await gerarExcel(v.itens, v.rel);
    const pasta = limpar(`Demonstrativo ${rotulo}CR ${cc} ${mes} ${a} - ${config.favorecido || 'sem nome'}${v.rel ? '' : ' (prévia)'}`);
    const r = await window.Pacote.montarPacote(window.JSZip, {
      pasta, excel, itens: v.itens, lerArquivo: arq => store.lerArquivo(arq),
      progresso: (f, t) => { b.textContent = `Documentos ${f}/${t}…`; },
    });
    if (await baixar(pasta + '.zip', r.blob)) {
      const avisos = [];
      if (r.faltando.length) avisos.push(`linha(s) ${r.faltando.join(', ')} sem documento anexado`);
      if (v.pend) avisos.push(`${v.pend} lançamento(s) sem data ou valor`);
      toast(avisos.length ? 'Pacote gerado. Atenção: ' + avisos.join('; ') + '.' : `Pacote gerado com a planilha e ${v.itens.length} documento(s).`, 6000);
    }
  } catch (e) { toast('Erro ao gerar o pacote: ' + (e.message || e.code || e)); }
  b.disabled = false; b.textContent = 'Pacote para a sede';
}
$('#bZip').addEventListener('click', () => { const v = verificar(); if (v) gerarPacote(v); });

/* ---------------- Fechamento (pode haver vários relatórios no mesmo mês) ---------------- */

$('#bFechar').addEventListener('click', () => {
  const itens = emAberto(); if (!itens.length) return;
  const pend = itens.filter(l => !l.data_aquisicao || l.valor == null).length;
  const f = $('#fFech'); const [a, m] = comp.split('-');
  f.numero.value = numeroSugerido();
  $('#fechResumo').textContent = `${itens.length} lançamento(s) em aberto de ${MESES[Number(m) - 1]} de ${a}, total ${brl(somar(itens))}.`;
  $('#fechPend').textContent = pend ? `Atenção: ${pend} lançamento(s) sem data ou valor.` : '';
  $('#fechPend').hidden = !pend;
  $('#dFech').showModal();
});
$('#fFech').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value !== 'ok') return;
  const f = e.target, itens = emAberto();
  const numero = f.numero.value.trim();
  if (!itens.length) return;
  if (!numero) { e.preventDefault(); toast('Informe o número do relatório.'); return; }
  if (fechamentos().some(x => x.numero === numero) && !f.dataset.rep) { e.preventDefault(); f.dataset.rep = '1'; toast(`Já existe um relatório ${numero}. Clique de novo em Fechar para usar o mesmo número.`, 6000); return; }
  delete f.dataset.rep;
  const rel = { id: uid(), comp, numero, fechado_em: hoje(), fechado_ts: new Date().toISOString(), qtd: itens.length, total: somar(itens) };
  const c = Object.assign({}, config, { fechamentos: fechamentos().concat(rel), proximo_numero: F.proximoRelatorio(numero, comp) });
  try {
    await store.gravarConfig(c); config = c;
    for (const l of itens) { await store.update(l.id, { fechamento: rel.id }); l.fechamento = rel.id; }
  } catch (err) { toast('Não foi possível fechar o relatório (' + (err.code || err.message || err) + '). Tente de novo.'); return; }
  vista = rel.id; desenharTabela();
  toast(`Relatório ${numero} fechado com ${itens.length} lançamento(s). Novos documentos entram no próximo relatório.`, 6000);
  if (f.baixar.checked) gerarPacote({ itens, rel, pend: itens.filter(l => !l.data_aquisicao || l.valor == null).length });
});

// só o último relatório fechado pode ser reaberto, para a numeração não ficar com buracos
$('#bReabrir').addEventListener('click', async () => {
  const b = $('#bReabrir'), rel = relatorio(vista), ult = ultimoFechamento();
  if (!rel || !ult || ult.id !== rel.id) return;
  if (!b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'Confirmar: reabrir ' + rel.numero; return; }
  try {
    for (const l of lancs.filter(x => x.fechamento === rel.id)) { await store.update(l.id, { fechamento: null }); l.fechamento = null; }
    const c = Object.assign({}, config, { fechamentos: fechamentos().filter(x => x.id !== rel.id), proximo_numero: rel.numero });
    await store.gravarConfig(c); config = c;
    vista = 'aberto'; desenharTabela();
    toast(`Relatório ${rel.numero} reaberto: os lançamentos voltaram para Em aberto.`);
  } catch (err) { toast('Não foi possível reabrir (' + (err.code || err.message || err) + ').'); }
});

$('#bBackup').addEventListener('click', async () => {
  const blob = new Blob([JSON.stringify({ versao: 1, gerado_em: new Date().toISOString(), config: Object.assign({}, config, { apikey: undefined }), lancamentos: lancs }, null, 1)], { type: 'application/json' });
  await baixar(`controle-fiscal-backup-${hoje()}.json`, blob);
});
$('#fRest').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const ids = new Set(lancs.map(l => l.id)); let n = 0;
    for (const l of j.lancamentos || []) if (l && l.id && !ids.has(l.id)) { await store.add(Object.assign({}, l, { arquivo: null })); n++; }
    if (j.config && !Object.keys(config).length) { await store.gravarConfig(j.config); config = j.config; }
    toast(`${n} lançamento(s) restaurado(s). Os arquivos originais não vêm no backup.`);
  } catch (err) { toast('Backup inválido.'); }
  e.target.value = '';
});

/* ---------------- Entrada de arquivos ---------------- */

$('#arq').addEventListener('change', e => { adicionarArquivos([...e.target.files]); e.target.value = ''; });
const drop = $('#drop');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
drop.addEventListener('drop', e => adicionarArquivos([...e.dataTransfer.files]));
document.addEventListener('paste', e => { const fs = [...(e.clipboardData && e.clipboardData.files || [])]; if (fs.length) adicionarArquivos(fs); });

for (const c of F.COMPETENCIAS) { const [a, m] = c.split('-'); $('#comp').append(el('option', { value: c }, `${MESES[Number(m) - 1].replace(/^./, x => x.toUpperCase())}/${a}`)); }
$('#comp').value = comp;
$('#vista').addEventListener('change', e => { vista = e.target.value; desenharTabela(); });
$('#comp').addEventListener('change', e => {
  if (!e.target.value) return;
  comp = e.target.value; vista = 'aberto';
  try { sessionStorage.setItem('cf.comp', comp); } catch (err) { /* ok */ }
  desenharTabela();
  fila.filter(i => i.estado === 'pronto').forEach(desenharItem);
});
try { const c = sessionStorage.getItem('cf.comp'); if (c && F.COMPETENCIAS.includes(c)) { comp = c; $('#comp').value = c; } } catch (e) { /* ok */ }

/* ---------------- Login e senha ---------------- */

const A = window.Acesso;
const ficha = u => u.usuario + ':' + u.hash.slice(0, 16);  // muda quando a senha muda
let usuarios = [];

function mostrarLogin(criar, msg) {
  const f = $('#fLogin');
  f.reset(); f.dataset.modo = criar ? 'criar' : 'entrar';
  $('#lTit').textContent = criar ? 'Crie seu acesso' : 'Entrar';
  $('#lDica').textContent = criar ? 'Primeiro uso neste aplicativo: escolha o usuário e a senha (mínimo de 8 caracteres, com letras e números).' : 'Informe seu usuário e senha.';
  $('#lConf').hidden = !criar; f.senha2.required = !!criar;
  f.senha.autocomplete = criar ? 'new-password' : 'current-password';
  $('#lBtn').textContent = criar ? 'Criar acesso e entrar' : 'Entrar';
  $('#lMsg').textContent = msg || '';
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#login').hidden = false; document.body.classList.add('bloq');
  f.usuario.focus();
}

function exigirLogin() {
  return new Promise(async ok => {
    exigirLogin.ok = ok;
    try { usuarios = await store.lerAcesso(); }
    catch (e) { mostrarLogin(false, 'Não foi possível verificar o acesso (' + (e.code || e.message) + '). Verifique a conexão e recarregue a página.'); $('#lBtn').disabled = true; return; }
    let f = ''; try { f = sessionStorage.getItem('cf.sessao') || ''; } catch (e) { /* ok */ }
    const u = usuarios.find(x => ficha(x) === f);
    if (u) { entrou(u); return; }
    mostrarLogin(!usuarios.length);
  });
}

function entrou(u) {
  sessao = u; liberado = true;
  try { sessionStorage.setItem('cf.sessao', ficha(u)); } catch (e) { /* ok */ }
  $('#login').hidden = true; document.body.classList.remove('bloq');
  $('#bSair').hidden = false; $('#bSair').title = 'Sair (' + u.nome + ')';
  desenharTabela();
  if (exigirLogin.ok) { const ok = exigirLogin.ok; exigirLogin.ok = null; ok(); }
}

let falhas = 0;
$('#fLogin').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, b = $('#lBtn'), msg = $('#lMsg');
  const nome = f.usuario.value, senha = f.senha.value;
  b.disabled = true; msg.textContent = 'Verificando…';
  try {
    if (f.dataset.modo === 'criar') {
      const p = !A.normalizar(nome) ? 'Informe o usuário.' : A.problemaSenha(senha) || (senha !== f.senha2.value ? 'As senhas não conferem.' : '');
      if (p) { msg.textContent = p; b.disabled = false; return; }
      const reg = await A.criar(nome, senha);
      usuarios = [reg]; await store.gravarAcesso(usuarios);
      entrou(reg); toast('Acesso criado.'); b.disabled = false; return;
    }
    const u = await A.verificar(usuarios, nome, senha);
    if (u) { falhas = 0; b.disabled = false; entrou(u); return; }
    falhas++;
    f.senha.value = ''; f.senha.focus();
    if (falhas >= 5) {
      msg.textContent = 'Muitas tentativas erradas. Aguarde 30 segundos.';
      setTimeout(() => { b.disabled = false; msg.textContent = ''; }, 30000); return;
    }
    msg.textContent = 'Usuário ou senha incorretos.';
  } catch (err) { msg.textContent = 'Erro: ' + (err.code || err.message || err); }
  b.disabled = false;
});

$('#bSair').addEventListener('click', () => {
  try { sessionStorage.removeItem('cf.sessao'); } catch (e) { /* ok */ }
  sessao = null; liberado = false;
  // tira da tela tudo o que foi carregado; os documentos na fila são descartados
  fila.forEach(i => { if (i.estado !== 'lendo') { i.estado = 'salvo'; desenharItem(i); } });
  $('#corpo').textContent = ''; $('#bSair').hidden = true;
  mostrarLogin(false);
});

$('#bSenha').addEventListener('click', () => { $('#dCfg').close(); $('#fSenha').reset(); $('#sMsg').textContent = ''; $('#dSenha').showModal(); });
$('#fSenha').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value !== 'ok') return;
  e.preventDefault();
  const f = e.target, msg = $('#sMsg');
  if (!sessao) return;
  msg.textContent = 'Verificando…';
  try {
    if (!(await A.verificar(usuarios, sessao.usuario, f.atual.value))) { msg.textContent = 'A senha atual não confere.'; return; }
    const p = A.problemaSenha(f.nova.value) || (f.nova.value !== f.nova2.value ? 'As senhas novas não conferem.' : '');
    if (p) { msg.textContent = p; return; }
    const reg = await A.criar(sessao.nome, f.nova.value);
    usuarios = usuarios.filter(x => x.usuario !== sessao.usuario).concat(reg);
    await store.gravarAcesso(usuarios);
    sessao = reg; try { sessionStorage.setItem('cf.sessao', ficha(reg)); } catch (err) { /* ok */ }
    $('#dSenha').close(); toast('Senha trocada.');
  } catch (err) { msg.textContent = 'Não foi possível trocar a senha (' + (err.code || err.message || err) + ').'; }
});

/* ---------------- Início ---------------- */

function entrarConsulta(downloads) {
  consulta = true; leitor = null; liberado = true;
  document.body.classList.add('consulta');
  ['#drop', '#fila', '#bConfig', '#bRenum', '#bFechar', '#bReabrir', '#bSair'].forEach(q => { const e = $(q); if (e) e.hidden = true; });
  if (!downloads) ['#bExport', '#bZip'].forEach(q => { $(q).hidden = true; });
  $('#consultaTxt').hidden = false;
  $('#modoTxt').textContent = '';
}

async function iniciar() {
  const noClaude = !!(window.claude && typeof window.claude.use === 'function');
  let db = null, assets = null, sample = null;
  if (noClaude) {
    [db, assets, sample] = await Promise.all(['db', 'assets', 'sample'].map(n => window.claude.use(n).catch(() => null)));
  }
  store = db ? storeClaude(db, assets) : storeLocal();
  if (sample) {
    const lim = await sample.limits().catch(() => null);
    leitor = lim && lim.images ? leitorClaude(sample, lim) : null;
    if (!consulta) $('#modoTxt').textContent = 'Modo Claude: a leitura usa o Claude da sua conta e os lançamentos ficam guardados neste aplicativo.';
    if (!leitor) aviso('Esta visualização não envia imagens ao Claude. Abra o aplicativo pelo claude.ai para a leitura automática.');
  } else if (!noClaude) {
    leitor = leitorAuto(); modoApi = true;
    $('#modoTxt').textContent = 'Modo navegador: a leitura é gratuita e feita aqui no navegador (QR code, texto do PDF e da foto). Se quiser uma leitura mais precisa, informe uma chave da API da Anthropic em Configurações (opcional, paga). Os lançamentos e arquivos ficam salvos neste navegador: baixe um backup de vez em quando.';
  } else {
    aviso('Leitura automática indisponível nesta visualização: os campos lidos terão de ser preenchidos à mão.');
  }
  // quem não é o dono (ex.: a sede, com link de visualização) só consulta: sem envio, edição ou configurações
  if (noClaude && db) {
    const user = await window.claude.use('user').catch(() => null);
    if (user && !(await user.isOwner())) entrarConsulta(await window.claude.use('downloads').catch(() => null));
  }
  // quem consulta (sede) não tem login; o responsável entra com usuário e senha antes de ver os dados
  if (!consulta) await exigirLogin();
  try { config = await store.lerConfig(); } catch (e) { config = {}; }
  mostrarSigla();
  desenharTabela();
  store.iniciar(dados => {
    lancs = dados;
    desenharTabela();
    // redesenha só os cartões cujo aviso de repetição mudou (não mexe em quem está digitando)
    fila.filter(i => i.estado === 'pronto').forEach(i => {
      const d = F.duplicado(lancs, i.dados), card = document.getElementById('q' + i.id);
      const mudou = (d && d.id) !== (i.dup && i.dup.id); i.dup = d;
      if (mudou || !(card && card.contains(document.activeElement))) desenharItem(i);
    });
  });
}
iniciar();
}
