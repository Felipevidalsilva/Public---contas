const test = require('node:test');
const assert = require('node:assert');
const ExcelJS = require('exceljs');
global.window = {};
require('../src/modelo.js');
const { preencherDemonstrativo } = require('../src/demonstrativo.js');

const item = i => ({ data_aquisicao: '2026-12-0' + (1 + (i % 9)), tipo: i % 2 ? 'CUPOM' : 'NF', numero: String(i + 1).padStart(2, '0'),
  descricao: 'Item ' + (i + 1), valor: 10 + i, data_lancamento: '2026-12-16' });

async function gerar(n) {
  const buf = await preencherDemonstrativo(ExcelJS, window.MODELO_DEMONSTRATIVO, {
    numero: '014/2026', emissao: '2026-12-16', local: 'OBRA X', centro_custo: '17', saldo: 0,
    favorecido: 'Fulano', pix: 'Pix: CPF', banco: 'Banco', cpf: '000', solicitante: 'Fulano', aprovacao: 'Beltrano',
    lancamentos: Array.from({ length: n }, (_, i) => item(i)),
  });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); return wb.worksheets[0];
}

test('preenche cabeçalho, itens e total no modelo', async () => {
  const ws = await gerar(3);
  assert.equal(ws.getCell('E1').value, 'Nº 014/2026');
  assert.equal(ws.getCell('A4').value, 'LOCAL: OBRA X');
  assert.equal(ws.getCell('B6').value, 'NF');
  assert.equal(ws.getCell('D8').value, 'Item 3');
  assert.equal(ws.getCell('F5').value, 'DATA LANÇ.');
  assert.equal(ws.getCell('E36').value.formula, 'SUM(E6:E35)');
  assert.equal(ws.getCell('B41').value, 'Fulano');
});

test('mais de 30 lançamentos insere linhas e move o rodapé', async () => {
  const ws = await gerar(34);
  assert.equal(ws.getCell('D39').value, 'Item 34');
  assert.equal(ws.getCell('E40').value.formula, 'SUM(E6:E39)');
  assert.equal(ws.getCell('B45').value, 'Fulano');
});

test('créditos do autor no fim da planilha e no rodapé impresso', async () => {
  const ws = await gerar(3);
  assert.equal(ws.getCell('A56').value, 'Created by Fevisi © 2026');
  assert.equal(ws.getCell('A57').value, 'Developed by Fevisi · All rights reserved');
  assert.ok(ws.headerFooter.oddFooter.includes('Created by Fevisi © 2026'));
  const ws2 = await gerar(34);
  assert.equal(ws2.getCell('A60').value, 'Created by Fevisi © 2026');
});
