/* Pacote de evidências para a sede: planilha + documentos numerados pela linha do demonstrativo.
   Sem dependências além do JSZip (passado como parâmetro): navegador (window.Pacote) e Node. */
(function (root) {
  const TIPO = { NF: 'NF', CUPOM: 'CUPOM', COMPROVANTE: 'COMPROV' };
  const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

  const limpar = s => String(s || '').replace(/[\\/:*?"<>|\r\n]+/g, '-').replace(/\s+/g, ' ').trim();
  const dataBr = iso => iso ? iso.split('-').reverse().join('-') : 'sem data';
  const valorBr = v => v == null ? 'sem valor' : 'R$ ' + Number(v).toFixed(2).replace('.', ',');

  function extensao(arq) {
    if (!arq) return 'bin';
    const m = String(arq.nome || '').match(/\.([a-z0-9]{2,5})$/i);
    return EXT[arq.mime] || (m ? m[1].toLowerCase() : 'bin');
  }

  /* "01 - NF 98765 - 03-12-2026 - R$ 334,90.pdf": a linha do demonstrativo vem primeiro,
     assim a pasta ordenada por nome fica na mesma ordem da planilha. */
  function nomeDocumento(l, linha) {
    const n = String(linha).padStart(2, '0');
    return limpar(`${n} - ${TIPO[l.tipo] || 'CUPOM'} ${l.numero || ''} - ${dataBr(l.data_aquisicao)} - ${valorBr(l.valor)}`) + '.' + extensao(l.arquivo);
  }

  /* Índice em CSV para Excel pt-BR (ponto e vírgula, BOM UTF-8) */
  function indiceCsv(itens) {
    const esc = v => { const s = String(v == null ? '' : v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const linhas = [['Linha', 'Data de emissão', 'Tipo', 'Nº doc.', 'Observação', 'Valor (R$)', 'Fornecedor', 'Data de lançamento', 'Arquivo']];
    itens.forEach((l, i) => linhas.push([
      i + 1, l.data_aquisicao ? l.data_aquisicao.split('-').reverse().join('/') : '', TIPO[l.tipo] || 'CUPOM', l.numero || '',
      l.descricao || '', l.valor == null ? '' : Number(l.valor).toFixed(2).replace('.', ','), l.fornecedor || '',
      l.data_lancamento ? l.data_lancamento.split('-').reverse().join('/') : '', l.arquivo ? nomeDocumento(l, i + 1) : 'sem arquivo',
    ]));
    linhas.push([], ['Created by Fevisi © 2026'], ['Developed by Fevisi · All rights reserved']);
    return '﻿' + linhas.map(r => r.map(esc).join(';')).join('\r\n') + '\r\n';
  }

  /* itens: lançamentos na ordem da planilha. lerArquivo(arq) -> Promise<Blob|null>.
     progresso(feitos, total) opcional. Resolve { blob, faltando: [linhas sem arquivo] }. */
  async function montarPacote(JSZip, { pasta, excel, itens, lerArquivo, progresso }) {
    const zip = new JSZip();
    const raiz = zip.folder(limpar(pasta));
    raiz.file(excel.nome, excel.dados);
    const docs = raiz.folder('Documentos');
    const faltando = [];
    for (let i = 0; i < itens.length; i++) {
      const l = itens[i];
      let blob = null;
      if (l.arquivo) { try { blob = await lerArquivo(l.arquivo); } catch (e) { blob = null; } }
      if (blob) docs.file(nomeDocumento(l, i + 1), blob);
      else faltando.push(i + 1);
      if (progresso) progresso(i + 1, itens.length);
    }
    raiz.file('Índice dos documentos.csv', indiceCsv(itens));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    return { blob, faltando };
  }

  const api = { nomeDocumento, indiceCsv, montarPacote, extensao };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pacote = api;
})(typeof window !== 'undefined' ? window : globalThis);
