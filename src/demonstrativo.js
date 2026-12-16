/* Preenche o modelo "Demonstrativo de despesas" (xlsx) com os lançamentos.
   Funciona no navegador (window.preencherDemonstrativo) e no Node (module.exports).
   ExcelJS é passado como parâmetro para não depender de bundler. */
(function (root) {
  const LINHA_INI = 6, LINHAS_MODELO = 30; // linhas 6..35 no modelo original

  function dataExcel(iso) { // "2026-12-02" -> Date em UTC (Excel não tem fuso)
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  // assinatura do autor: aparece na planilha (rodapé impresso e células finais) e nas propriedades do arquivo
  const CREDITOS = ['Created by Fevisi © 2026', 'Developed by Fevisi · All rights reserved'];

  function montarModelo(ExcelJS, modelo) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Fevisi'; wb.lastModifiedBy = 'Fevisi';
    wb.description = CREDITOS.join(' · ');
    const ws = wb.addWorksheet('Demonstrativo');
    const m = JSON.parse(JSON.stringify(modelo)); // cópia: o model é alterado pelo ExcelJS
    ws.model = Object.assign({}, ws.model, {
      cols: m.cols, rows: m.rows, merges: m.merges, views: m.views,
      pageSetup: Object.assign({}, ws.pageSetup, m.pageSetup), properties: Object.assign({}, ws.properties, m.properties),
      name: 'Demonstrativo',
    });
    if (m.logo) {
      const id = wb.addImage({ base64: m.logo.base64, extension: 'png' });
      ws.addImage(id, { tl: m.logo.tl, ext: m.logo.ext, editAs: 'oneCell' });
    }
    return { wb, ws };
  }

  /* Identidade visual TechPrime: azul-marinho e laranja do logotipo */
  const COR = { navy: 'FF363862', laranja: 'FFF37A46', laranjaClaro: 'FFFDEDE5', zebra: 'FFF4F4F8', linha: 'FFC9CAD9', texto: 'FF1D1F2E', branco: 'FFFFFFFF' };
  const fino = { style: 'thin', color: { argb: COR.linha } };
  const grade = { top: fino, left: fino, bottom: fino, right: fino };
  const solido = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

  function pintar(cel, { fill, cor, negrito, tamanho, alinh, borda } = {}) {
    const fonte = Object.assign({ name: 'Aptos Narrow', family: 2, size: 11 }, cel.font || {});
    delete fonte.theme; delete fonte.scheme;
    if (cor) fonte.color = { argb: cor };
    if (negrito !== undefined) fonte.bold = negrito;
    if (tamanho) fonte.size = tamanho;
    cel.font = fonte;
    if (fill) cel.fill = solido(fill);
    if (alinh) cel.alignment = Object.assign({ vertical: 'middle' }, alinh);
    if (borda) cel.border = borda;
  }

  function aplicarIdentidade(ws, ult, off, sigla) {
    const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
    ws.getColumn(2).width = Math.max(ws.getColumn(2).width || 0, 12);
    // cabeçalho: título, número e data
    pintar(ws.getCell('D2'), { cor: COR.navy, negrito: true, tamanho: 16, alinh: { horizontal: 'center' } });
    pintar(ws.getCell('E1'), { fill: COR.navy, cor: COR.branco, negrito: true, tamanho: 12, alinh: { horizontal: 'center' } });
    pintar(ws.getCell('E3'), { cor: COR.navy, negrito: true, alinh: { horizontal: 'center' }, borda: grade });
    ws.getCell('E3').numFmt = 'dd/mm/yyyy';
    // faixa do local com linha laranja
    cols.forEach(c => pintar(ws.getCell(c + '4'), { cor: COR.navy, negrito: true, tamanho: 12, alinh: { horizontal: c === 'A' ? 'left' : 'center' },
      borda: { bottom: { style: 'medium', color: { argb: COR.laranja } } } }));
    ws.getRow(4).height = 20;
    // títulos das colunas
    cols.forEach(c => pintar(ws.getCell(c + '5'), { fill: COR.navy, cor: COR.branco, negrito: true, alinh: { horizontal: 'center' }, borda: grade }));
    ws.getRow(5).height = 22;
    // linhas de lançamento: zebrado, sem negrito, grade clara
    for (let r = LINHA_INI; r <= ult; r++) {
      const z = (r - LINHA_INI) % 2 === 1 ? COR.zebra : COR.branco;
      cols.forEach(c => pintar(ws.getCell(c + r), { fill: z, cor: COR.texto, negrito: false, tamanho: 11, borda: grade,
        alinh: { horizontal: c === 'D' ? 'left' : c === 'E' ? undefined : 'center', indent: c === 'D' ? 1 : undefined } }));
      ws.getRow(r).height = 18;
    }
    // total em laranja
    const t = 36 + off;
    pintar(ws.getCell('D' + t), { fill: COR.laranja, cor: COR.branco, negrito: true, tamanho: 12, alinh: { horizontal: 'right', indent: 1 }, borda: grade });
    pintar(ws.getCell('E' + t), { fill: COR.laranja, cor: COR.branco, negrito: true, tamanho: 12, borda: grade });
    ['A', 'B', 'C', 'F'].forEach(c => { const cel = ws.getCell(c + t); cel.border = {}; cel.fill = { type: 'pattern', pattern: 'none' }; });
    ws.getRow(t).height = 22;
    // centro de custo e saldo
    pintar(ws.getCell('A' + (38 + off)), { cor: COR.navy, negrito: true });
    pintar(ws.getCell('B' + (38 + off)), { cor: COR.navy, negrito: true, alinh: { horizontal: 'left' } });
    pintar(ws.getCell('D' + (39 + off)), { cor: COR.navy, negrito: true, alinh: { horizontal: 'right', indent: 1 } });
    pintar(ws.getCell('E' + (39 + off)), { cor: COR.navy, negrito: true, fill: COR.laranjaClaro, borda: grade });
    try { ws.mergeCells(`B${43 + off}:D${43 + off}`); } catch (e) { /* já mesclada */ }
    // dados bancários: rótulos em azul, valores com grade
    for (let r = 40 + off; r <= 43 + off; r++) {
      pintar(ws.getCell('A' + r), { fill: COR.navy, cor: COR.branco, negrito: true, borda: grade });
      ['B', 'C', 'D'].forEach(c => pintar(ws.getCell(c + r), { cor: COR.texto, negrito: false, borda: grade, alinh: { horizontal: 'left', indent: 1 } }));
      ['E', 'F'].forEach(c => { ws.getCell(c + r).border = {}; });
      ws.getRow(r).height = 18;
    }
    // assinaturas
    [48, 53].forEach(r => pintar(ws.getCell('D' + (r + off)), { cor: COR.navy, negrito: true, alinh: { horizontal: 'center' },
      borda: { top: { style: 'thin', color: { argb: COR.navy } } } }));
    ws.headerFooter = { oddFooter: '&L&8TechPrime Engenharia · Controle Fiscal' + (sigla ? ' - ' + sigla : '') +
      '&C&7' + CREDITOS.join('\n') + '&R&8Página &P de &N' };
    // créditos no fim da folha, discretos
    CREDITOS.forEach((txt, i) => {
      const r = 56 + off + i;
      try { ws.mergeCells(`A${r}:F${r}`); } catch (e) { /* já mesclada */ }
      const cel = ws.getCell('A' + r);
      cel.value = txt;
      cel.font = { name: 'Calibri', size: 8, italic: true, color: { argb: 'FF8A8CA3' } };
      cel.alignment = { horizontal: 'center', vertical: 'middle' };
    });
  }

  async function preencherDemonstrativo(ExcelJS, modelo, dados) {
    const { wb, ws } = montarModelo(ExcelJS, modelo);
    const itens = dados.lancamentos || [];
    const extra = Math.max(0, itens.length - LINHAS_MODELO);

    if (extra) {
      // desfaz mesclagens abaixo da tabela, insere linhas copiando o estilo da última
      ['B40:D40', 'B41:D41', 'B42:D42'].forEach(r => { try { ws.unMergeCells(r); } catch (e) {} });
      ws.duplicateRow(LINHA_INI + LINHAS_MODELO - 1, extra, true);
      [40, 41, 42].forEach(r => ws.mergeCells(`B${r + extra}:D${r + extra}`));
    }
    const ult = LINHA_INI + LINHAS_MODELO - 1 + extra; // última linha de itens
    const off = extra;
    const fmtData = 'dd/mm/yyyy';

    ws.getCell('E1').value = `Nº ${dados.numero || ''}`;
    ws.getCell('E3').value = dataExcel(dados.emissao);
    ws.getCell('E3').numFmt = fmtData;
    ws.getCell('A4').value = `LOCAL: ${dados.local || ''}`;

    // coluna extra: data de lançamento
    const h = ws.getCell('F5');
    h.value = 'DATA LANÇ.';
    h.style = JSON.parse(JSON.stringify(ws.getCell('E5').style));
    ws.getColumn(6).width = 14;

    for (let i = 0; i < LINHAS_MODELO + extra; i++) {
      const r = LINHA_INI + i, it = itens[i];
      const est = JSON.parse(JSON.stringify(ws.getCell(`E${LINHA_INI}`).style));
      ['A', 'B', 'C', 'D', 'E'].forEach(c => {
        const cel = ws.getCell(`${c}${r}`);
        cel.value = null;
        if (r > LINHA_INI) cel.style = JSON.parse(JSON.stringify(ws.getCell(`${c}${LINHA_INI}`).style));
      });
      if (r >= LINHA_INI + LINHAS_MODELO) ws.getRow(r).height = ws.getRow(LINHA_INI).height;
      const f = ws.getCell(`F${r}`);
      f.style = est; f.numFmt = fmtData; f.alignment = { horizontal: 'center' };
      if (!it) continue;
      const a = ws.getCell(`A${r}`); a.value = dataExcel(it.data_aquisicao); a.numFmt = fmtData;
      a.alignment = { horizontal: 'center' };
      ws.getCell(`B${r}`).value = it.tipo === 'NF' ? 'NF' : it.tipo === 'COMPROVANTE' ? 'COMPROV.' : 'CUPOM';
      ws.getCell(`B${r}`).alignment = { horizontal: 'center' };
      ws.getCell(`C${r}`).value = it.numero || '';
      ws.getCell(`C${r}`).alignment = { horizontal: 'center' };
      ws.getCell(`D${r}`).value = it.descricao || '';
      const e = ws.getCell(`E${r}`); e.value = Number(it.valor) || 0;
      e.numFmt = '_-"R$"\\ * #,##0.00_-;\\-"R$"\\ * #,##0.00_-;_-"R$"\\ * "-"??_-;_-@_-';
      f.value = dataExcel(it.data_lancamento);
    }

    const total = itens.reduce((s, it) => s + (Number(it.valor) || 0), 0);
    ws.getCell(`E${36 + off}`).value = { formula: `SUM(E${LINHA_INI}:E${ult})`, result: total };
    ws.getCell(`B${38 + off}`).value = dados.centro_custo || '';
    ws.getCell(`E${39 + off}`).value = Number(dados.saldo) || 0;
    ws.getCell(`B${40 + off}`).value = dados.pix || '';
    ws.getCell(`B${41 + off}`).value = dados.favorecido || '';
    ws.getCell(`B${42 + off}`).value = dados.banco || '';
    ws.getCell(`B${43 + off}`).value = dados.cpf || '';
    ws.getCell(`D${48 + off}`).value = `Solicitante: ${dados.solicitante || ''}`;
    ws.getCell(`D${53 + off}`).value = `Aprovação: ${dados.aprovacao || ''}`;
    aplicarIdentidade(ws, ult, off, dados.sigla);
    if (ws.pageSetup) { ws.pageSetup.printArea = `A1:F${57 + off}`; ws.pageSetup.fitToPage = true; ws.pageSetup.fitToWidth = 1; ws.pageSetup.fitToHeight = 0; }
    wb.calcProperties = { fullCalcOnLoad: true };
    return wb.xlsx.writeBuffer();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { preencherDemonstrativo, CREDITOS };
  else { root.preencherDemonstrativo = preencherDemonstrativo; root.CREDITOS = CREDITOS; }
})(typeof window !== 'undefined' ? window : globalThis);
