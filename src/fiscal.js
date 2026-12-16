/* Regras fiscais do Controle Fiscal: chave de acesso, QR code de NFC-e / CF-e SAT,
   instruções de leitura para o Claude e numeração dos cupons.
   Sem dependências: roda no navegador (window.Fiscal) e no Node (module.exports). */
(function (root) {
  // Modelos de documento fiscal eletrônico (posições 21-22 da chave de acesso)
  const MODELOS = {
    '55': { nome: 'NF-e', tipo: 'NF' },
    '57': { nome: 'CT-e', tipo: 'NF' },
    '65': { nome: 'NFC-e', tipo: 'CUPOM' },
    '59': { nome: 'CF-e SAT', tipo: 'CUPOM' },
  };

  function dvChave(chave43) { // dígito verificador módulo 11 (pesos 2..9 da direita p/ esquerda)
    let soma = 0, peso = 2;
    for (let i = chave43.length - 1; i >= 0; i--) {
      soma += Number(chave43[i]) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  }

  /* Decompõe a chave de acesso de 44 dígitos:
     cUF(2) AAMM(4) CNPJ(14) modelo(2) série(3) número(9) tpEmis(1) código(8) DV(1) */
  function lerChave(chave) {
    const c = String(chave || '').replace(/\D/g, '');
    if (c.length !== 44) return null;
    if (dvChave(c.slice(0, 43)) !== Number(c[43])) return null;
    const modelo = c.slice(20, 22);
    const cnpj = c.slice(6, 20);
    return {
      chave: c,
      uf: c.slice(0, 2),
      ano: 2000 + Number(c.slice(2, 4)),
      mes: Number(c.slice(4, 6)),
      cnpj,
      cnpj_formatado: cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'),
      modelo,
      modelo_nome: (MODELOS[modelo] || {}).nome || 'modelo ' + modelo,
      tipo: (MODELOS[modelo] || {}).tipo || 'NF',
      serie: String(Number(c.slice(22, 25))),
      numero: String(Number(c.slice(25, 34))),
    };
  }

  function acharChave(texto) { // procura uma chave válida em texto livre (QR, PDF)
    const t = String(texto || '');
    const candidatos = t.replace(/[ .\-\n]/g, '').match(/\d{44}/g) || [];
    for (const c of candidatos) { const k = lerChave(c); if (k) return k; }
    // chave impressa em blocos de 4 dígitos ("3524 1234 ...")
    const blocos = t.match(/(?:\d{4}\s){10}\d{4}/g) || [];
    for (const b of blocos) { const k = lerChave(b); if (k) return k; }
    return null;
  }

  /* Interpreta o conteúdo de um QR code de cupom fiscal.
     NFC-e: URL da SEFAZ com p=chave|versão|ambiente|... (offline traz dia e valor).
     CF-e SAT: chave|AAAAMMDDhhmmss|valor|CPF|assinatura. */
  function lerQr(conteudo) {
    if (!conteudo) return null;
    const txt = String(conteudo).trim();
    const out = { bruto: txt.slice(0, 600) };
    let p = txt;
    const m = txt.match(/[?&]p=([^&#\s]+)/i);
    if (m) { try { p = decodeURIComponent(m[1]); } catch (e) { p = m[1]; } }
    const partes = p.split('|');
    const chave = lerChave(partes[0]) || acharChave(txt);
    if (chave) out.chave = chave;
    // CF-e SAT: segundo campo é data/hora AAAAMMDDhhmmss, terceiro o valor
    if (partes.length >= 3 && /^\d{14}$/.test(partes[1])) {
      out.data = `${partes[1].slice(0, 4)}-${partes[1].slice(4, 6)}-${partes[1].slice(6, 8)}`;
      const v = Number(String(partes[2]).replace(',', '.'));
      if (v > 0) out.valor = v;
    }
    // NFC-e emitida em contingência (tpEmis 9): p=chave|2|amb|dia|valor|digVal|idCSC|hash
    if (chave && chave.chave[34] === '9' && partes.length >= 5 && /^\d{1,2}$/.test(partes[3])) {
      out.data = `${chave.ano}-${String(chave.mes).padStart(2, '0')}-${partes[3].padStart(2, '0')}`;
      const v = Number(partes[4]);
      if (v > 0) out.valor = v;
    }
    return out.chave || out.data ? out : null;
  }

  // Esquema JSON pedido ao Claude (também usado como structured output na API)
  const ESQUEMA = {
    type: 'object',
    additionalProperties: false,
    required: ['legivel', 'tipo', 'modelo', 'data_aquisicao', 'valor_total', 'numero_nf',
      'fornecedor', 'cnpj', 'chave_acesso', 'sugestao_descricao', 'observacao'],
    properties: {
      legivel: { type: 'boolean', description: 'false se não for um documento fiscal ou estiver ilegível' },
      tipo: { type: 'string', enum: ['NF', 'CUPOM', 'COMPROVANTE'] },
      modelo: { type: 'string', description: 'NF-e, NFC-e, CF-e SAT, NFS-e, cupom ECF, recibo, comprovante Pix, depósito, transferência, boleto...' },
      data_aquisicao: { type: ['string', 'null'], description: 'data de emissão do documento (ou da operação, em comprovante bancário) no formato AAAA-MM-DD' },
      valor_total: { type: ['number', 'null'], description: 'valor total pago, em reais' },
      numero_nf: { type: ['string', 'null'], description: 'número da nota, sem zeros à esquerda' },
      fornecedor: { type: ['string', 'null'], description: 'emitente da nota ou cupom; em comprovante, o favorecido/destinatário' },
      cnpj: { type: ['string', 'null'], description: 'CNPJ do emitente, só dígitos' },
      chave_acesso: { type: ['string', 'null'], description: '44 dígitos, se impressa' },
      sugestao_descricao: { type: 'string', description: 'de 2 a 5 palavras resumindo o que foi comprado' },
      observacao: { type: 'string', description: 'vazio, ou o que não foi possível ler' },
    },
  };

  function instrucoes(contexto) {
    const linhas = [
      'Você é um leitor de documentos brasileiros de despesa: notas fiscais (NF-e/DANFE, NFS-e), cupons (NFC-e, CF-e SAT, ECF), recibos e comprovantes bancários (Pix, depósito, transferência, TED/DOC, boleto pago).',
      'As imagens anexas são de UM único documento (a mesma foto pode vir inteira e em partes ampliadas).',
      'Extraia os dados e responda SOMENTE com um objeto JSON com estes campos:',
      JSON.stringify(ESQUEMA.properties),
      '',
      'Regras:',
      '- data_aquisicao: a DATA DE EMISSÃO do documento (não a data de vencimento, de autorização ou de impressão). Em comprovante bancário, a data em que a operação foi feita. Datas brasileiras são DD/MM/AAAA. Responda AAAA-MM-DD.',
      '- valor_total: o "VALOR TOTAL R$", "Valor a pagar" ou "Total da nota", já com descontos; em comprovante, o valor da operação (valor pago/transferido/depositado). Nunca use troco, valor recebido em dinheiro, subtotal antes do desconto, saldo ou tributos. Use ponto como separador decimal (1234.56).',
      '- tipo: "NF" para nota fiscal (NF-e modelo 55, DANFE, NFS-e de serviço, nota fiscal avulsa); "CUPOM" para NFC-e (modelo 65), CF-e SAT (modelo 59), cupom fiscal ECF e recibos de caixa; "COMPROVANTE" para comprovante de Pix, depósito, transferência, TED/DOC, boleto pago ou recibo de pagamento.',
      '- numero_nf: número da nota fiscal (campo "Nº" do DANFE ou da NFS-e), só quando tipo = "NF". Para cupom use null.',
      '- fornecedor: razão social ou nome fantasia do emitente (quem vendeu).',
      '- Se um campo não estiver visível ou legível, use null. NUNCA invente ou estime valores ou datas.',
      '- sugestao_descricao: resumo curto em português do que foi comprado (ex.: "Material elétrico", "Combustível", "Refeição").',
    ];
    if (contexto && contexto.qr) {
      linhas.push('', 'Dados lidos do QR code do documento (confiáveis; use-os para conferir a leitura):', JSON.stringify(contexto.qr));
    }
    if (contexto && contexto.textoPdf) {
      linhas.push('', 'Texto extraído do PDF (use junto com as imagens):', contexto.textoPdf.slice(0, 30000));
    }
    return linhas.join('\n');
  }

  function numero(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : null;
    let s = String(v).replace(/[^\d,.-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56 -> 1234.56
    const n = Number(s);
    return isFinite(n) && s !== '' ? Math.round(n * 100) / 100 : null;
  }

  function dataIso(v) {
    if (!v) return null;
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) { const a = m[3].length === 2 ? '20' + m[3] : m[3]; return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return null;
  }

  /* Junta a leitura do Claude com o que veio do QR code / chave (que prevalece). */
  function consolidar(leitura, qr) {
    const l = leitura || {};
    const r = {
      legivel: l.legivel !== false,
      tipo: l.tipo === 'NF' || l.tipo === 'COMPROVANTE' ? l.tipo : 'CUPOM',
      modelo: l.modelo || '',
      data_aquisicao: dataIso(l.data_aquisicao),
      valor: numero(l.valor_total),
      numero_nf: l.numero_nf ? String(l.numero_nf).replace(/^0+(?=\d)/, '') : null,
      fornecedor: l.fornecedor || null,
      cnpj: l.cnpj ? String(l.cnpj).replace(/\D/g, '') || null : null,
      chave: null,
      sugestao: l.sugestao_descricao || '',
      observacao: l.observacao || '',
      fonte: 'leitura',
    };
    const k = (qr && qr.chave) || lerChave(l.chave_acesso) || null;
    if (k) {
      r.chave = k.chave;
      r.tipo = k.tipo;
      r.modelo = k.modelo_nome;
      r.cnpj = k.cnpj;
      if (k.tipo === 'NF') r.numero_nf = k.numero;
      r.fonte = 'leitura + chave de acesso';
      // a chave traz ano/mês: se a leitura divergir, a data lida é suspeita
      if (r.data_aquisicao && r.data_aquisicao.slice(0, 7) !== `${k.ano}-${String(k.mes).padStart(2, '0')}`) {
        r.observacao = (r.observacao ? r.observacao + ' ' : '') + 'Mês da data lida difere do mês da chave de acesso.';
      }
    }
    if (qr && qr.data) r.data_aquisicao = qr.data;
    if (qr && qr.valor) r.valor = qr.valor;
    if (r.tipo !== 'NF') r.numero_nf = null;
    return r;
  }

  /* Cupons e comprovantes têm sequência própria por competência: 01, 02, 03... (NF usa o número da nota) */
  function proximoNumero(lancamentos, comp, tipo = 'CUPOM') {
    const usados = lancamentos.filter(l => l.comp === comp && l.tipo === tipo).map(l => parseInt(l.numero, 10) || 0);
    return String((usados.length ? Math.max(...usados) : 0) + 1).padStart(2, '0');
  }

  function duplicado(lancamentos, novo) {
    return lancamentos.find(l =>
      (novo.chave && l.chave === novo.chave) ||
      (novo.valor && l.valor === novo.valor && l.data_aquisicao === novo.data_aquisicao &&
        ((novo.cnpj && l.cnpj === novo.cnpj) || (novo.numero_nf && l.numero === novo.numero_nf)))
    ) || null;
  }

  // Competências atendidas pelo controle: dezembro de 2026 a dezembro de 2027
  const COMPETENCIAS = Array.from({ length: 13 }, (_, i) => {
    const m = 11 + i; return `${2026 + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}`;
  });
  // mês de hoje se estiver na lista; antes dela, a primeira; depois, a última
  function competenciaInicial(hojeIso, lista = COMPETENCIAS) {
    const m = String(hojeIso || '').slice(0, 7);
    if (lista.includes(m)) return m;
    return m < lista[0] ? lista[0] : lista[lista.length - 1];
  }

  /* Número sugerido para o próximo relatório (fechamento).
     "014/2026" -> "015/2026". Se a competência for de outro ano, recomeça: "001/2027".
     Sem número anterior: "001/<ano da competência>". */
  function proximoRelatorio(anterior, comp) {
    const ano = String(comp || '').slice(0, 4);
    const m = String(anterior || '').trim().match(/^(\d+)\s*\/\s*(\d{4})$/);
    if (!m) {
      const n = String(anterior || '').trim().match(/^(\d+)$/);
      return n ? String(Number(n[1]) + 1).padStart(n[1].length, '0') : '001/' + ano;
    }
    if (ano && m[2] !== ano) return '001/' + ano;
    return String(Number(m[1]) + 1).padStart(Math.max(3, m[1].length), '0') + '/' + m[2];
  }


  /* ---------- Leitura gratuita: extrai os dados do TEXTO do documento ----------
     O texto vem do PDF (pdf.js) ou da foto (OCR com Tesseract, no navegador).
     Nunca inventa: campo não encontrado volta null para o usuário preencher. */
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const MESES_PT = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

  function datasNoTexto(t) {
    const out = [];
    const ok = (d, m, a, idx) => {
      a = Number(a); if (a < 100) a += 2000;
      d = Number(d); m = Number(m);
      if (a < 2020 || a > 2040 || m < 1 || m > 12 || d < 1 || d > 31) return;
      out.push({ iso: `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, idx });
    };
    let m; const r1 = /(?<!\d)(\d{1,2})\s?[\/.\-]\s?(\d{1,2})\s?[\/.\-]\s?(\d{4}|\d{2})(?!\d)/g;
    while ((m = r1.exec(t))) ok(m[1], m[2], m[3], m.index);
    const r2 = /(?<!\d)(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?\s*(?:de\s+)?(\d{4})(?!\d)/gi;
    while ((m = r2.exec(t))) ok(m[1], MESES_PT[m[2].toLowerCase()], m[3], m.index);
    return out.sort((a, b) => a.idx - b.idx);
  }

  // valores em reais: 1.234,56 · 85,40 · 85.40 (OCR às vezes troca a vírgula por ponto)
  function valoresNoTexto(t) {
    const out = []; let m;
    const r = /(?<![\d.,\/])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?![.,\/]?\d)/g;
    while ((m = r.exec(t))) { const v = numero(m[1].includes(',') ? m[1] : m[1].replace('.', ',')); if (v > 0) out.push({ v, idx: m.index }); }
    return out;
  }

  function cnpjValido(c) {
    c = String(c).replace(/\D/g, '');
    if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
    return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
  }

  // em ordem de confiança; a janela é o trecho logo depois do rótulo
  const ROTULOS_VALOR = [
    /VALOR\s+(?:TOTAL\s+)?A\s+PAGAR/g,
    /VALOR\s+TOTAL\s+DA\s+NOTA/g,
    /VALOR\s+(?:DO\s+|DA\s+)?(?:PIX|PAGAMENTO|PAGO|TRANSFERIDO|TRANSFERENCIA|DEPOSITADO|DEPOSITO|DOCUMENTO)/g,
    /VALOR\s+TOTAL/g,
    /TOTAL\s+(?:R\s?\$|GERAL|PAGO)/g,
    /(?<![A-Z])TOTAL(?![A-Z])/g,
    /(?<![A-Z])VALOR(?![A-Z])/g,
  ];
  const RUIDO_VALOR = /TROCO|TRIBUT|APROX|DESCONTO|ACRESCIMO|SUBTOTAL|ITENS|QTD|QUANT|SALDO|LIMITE|RECEBIDO|DINHEIRO|12\.741/;

  function valorPorRotulo(T) {
    for (const r of ROTULOS_VALOR) {
      r.lastIndex = 0; let m;
      while ((m = r.exec(T))) {
        const antes = T.slice(Math.max(0, m.index - 25), m.index).split('\n').pop();   // só a mesma linha
        if (RUIDO_VALOR.test(antes + m[0])) continue;
        const janela = T.slice(m.index + m[0].length, m.index + m[0].length + 90);
        const v = valoresNoTexto(janela)[0];
        if (v && !RUIDO_VALOR.test(janela.slice(0, v.idx))) return v.v;
      }
    }
    return null;
  }

  function dataPorRotulo(T, datas) {
    const r = /EMISSAO|DATA\s+(?:DA\s+|DO\s+)?(?:TRANSA|OPERA|PAGAMENTO|DEPOSITO|TRANSFERENCIA|EFETIVA)|REALIZAD[OA]\s+EM|EFETUAD[OA]\s+EM|(?<![A-Z])DATA(?![A-Z])/g;
    let m;
    while ((m = r.exec(T))) {
      const d = datas.find(x => x.idx >= m.index && x.idx - m.index < 90);
      if (d) return d.iso;
    }
    return datas.length ? datas[0].iso : null;
  }

  function lerTexto(texto) {
    const bruto = String(texto || '');
    const T = semAcento(bruto).toUpperCase();
    const r = { legivel: false, tipo: 'CUPOM', modelo: '', data_aquisicao: null, valor_total: null, numero_nf: null,
      fornecedor: null, cnpj: null, chave_acesso: null, sugestao_descricao: '', observacao: '' };
    if (T.replace(/\s/g, '').length < 15) return r;
    // tipo de documento
    if (/\bPIX\b|COMPROVANTE|TRANSFERENCIA|DEPOSITO|\bTED\b|\bDOC\b|PAGAMENTO EFETUADO|BOLETO/.test(T) && !/DANFE|NFC-?E|CUPOM|SAT\b|CF-?E/.test(T)) {
      r.tipo = 'COMPROVANTE'; r.modelo = /\bPIX\b/.test(T) ? 'Comprovante Pix' : /DEPOSITO/.test(T) ? 'Comprovante de depósito' : 'Comprovante';
    } else if (/DANFE|NOTA FISCAL ELETRONICA|NF-?E\b(?!.*NFC)|NFS-?E|NOTA FISCAL DE SERVICO/.test(T) && !/NFC-?E|CONSUMIDOR/.test(T)) {
      r.tipo = 'NF'; r.modelo = /NFS-?E|SERVICO/.test(T) ? 'NFS-e' : 'NF-e';
    } else {
      r.modelo = /NFC-?E|CONSUMIDOR/.test(T) ? 'NFC-e' : /SAT\b|CF-?E/.test(T) ? 'CF-e SAT' : 'Cupom';
    }
    // valor: rótulo conhecido; numa NF sem rótulo legível, o maior valor costuma ser o total
    r.valor_total = valorPorRotulo(T);
    if (r.valor_total == null && r.tipo === 'NF') { const vs = valoresNoTexto(T); if (vs.length) r.valor_total = Math.max(...vs.map(x => x.v)); }
    r.data_aquisicao = dataPorRotulo(T, datasNoTexto(T));
    // CNPJ do emitente: o primeiro válido
    const cs = T.match(/\d{2}\s?\.?\s?\d{3}\s?\.?\s?\d{3}\s?\/?\s?\d{4}\s?-?\s?\d{2}/g) || [];
    const c = cs.map(x => x.replace(/\D/g, '')).find(cnpjValido);
    if (c) r.cnpj = c;
    // número da NF ("Nº 000.098.765")
    if (r.tipo === 'NF') {
      const n = T.match(/N[O0º°]?\s*[º°.:]\s*(\d{3}\.\d{3}\.\d{3}|\d{1,9})(?!\d)/) || T.match(/NUMERO\s*:?\s*(\d{1,9})(?!\d)/);
      if (n) r.numero_nf = n[1].replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    }
    const k = acharChave(bruto); if (k) r.chave_acesso = k.chave;
    // fornecedor: em comprovante, o favorecido; em cupom, a primeira linha com nome
    const linhas = bruto.split(/\n/).map(x => x.trim()).filter(Boolean);
    const fav = bruto.match(/(?:Para|Destino|Favorecido|Recebedor|Destinat[aá]rio)\s*:?\s*([A-Za-zÀ-ú][A-Za-zÀ-ú .&'-]{3,60})/i);
    if (r.tipo === 'COMPROVANTE' && fav) r.fornecedor = fav[1].trim();
    else if (linhas.length > 1) { const l = linhas.find(x => /[A-Za-z]{4,}/.test(x) && !/DANFE|DOCUMENTO|CUPOM|NOTA|COMPROVANTE/i.test(x)); if (l) r.fornecedor = l.slice(0, 60); }
    r.legivel = !!(r.valor_total || r.data_aquisicao || r.cnpj || r.chave_acesso);
    return r;
  }

  const api = { lerTexto, datasNoTexto, valoresNoTexto, cnpjValido, COMPETENCIAS, competenciaInicial, proximoRelatorio, lerChave, acharChave, lerQr, dvChave, ESQUEMA, instrucoes, consolidar, proximoNumero, proximoCupom: (l, c) => proximoNumero(l, c, 'CUPOM'), duplicado, numero, dataIso };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fiscal = api;
})(typeof window !== 'undefined' ? window : globalThis);
