const test = require('node:test');
const assert = require('node:assert');
const JSZip = require('jszip');
const P = require('../src/pacote.js');

const itens = [
  { tipo: 'NF', numero: '98765', data_aquisicao: '2026-12-03', valor: 334.9, descricao: 'Pagamento', arquivo: { id: 'a', nome: 'danfe.pdf', mime: 'application/pdf' } },
  { tipo: 'CUPOM', numero: '01', data_aquisicao: '2026-12-05', valor: 85.4, descricao: 'Pagamento; limpeza', arquivo: { id: 'b', nome: 'IMG_1.JPG', mime: 'image/jpeg' } },
  { tipo: 'COMPROVANTE', numero: '01', data_aquisicao: null, valor: null, descricao: 'Depósito', arquivo: null },
];

test('nome do documento traz a linha, o tipo, o número, a data e o valor', () => {
  assert.equal(P.nomeDocumento(itens[0], 1), '01 - NF 98765 - 03-12-2026 - R$ 334,90.pdf');
  assert.equal(P.nomeDocumento(itens[1], 2), '02 - CUPOM 01 - 05-12-2026 - R$ 85,40.jpg');
});

test('índice CSV escapa ponto e vírgula e marca documento sem arquivo', () => {
  const csv = P.indiceCsv(itens);
  assert.ok(csv.startsWith('﻿Linha;'));
  assert.ok(csv.includes('"Pagamento; limpeza"'));
  assert.ok(csv.includes('sem arquivo'));
  assert.ok(csv.includes('Developed by Fevisi · All rights reserved'));
});

test('monta o zip com planilha, documentos numerados e índice', async () => {
  const { blob, faltando } = await P.montarPacote(JSZip, {
    pasta: 'Demonstrativo CR 017 dezembro 2026',
    excel: { nome: 'Demonstrativo.xlsx', dados: Buffer.from('x') },
    itens,
    lerArquivo: async a => Buffer.from(a.id),
  });
  assert.deepEqual(faltando, [3]);
  const z = await JSZip.loadAsync(await blob.arrayBuffer());
  const nomes = Object.keys(z.files).filter(n => !n.endsWith('/')).sort();
  assert.deepEqual(nomes, [
    'Demonstrativo CR 017 dezembro 2026/Demonstrativo.xlsx',
    'Demonstrativo CR 017 dezembro 2026/Documentos/01 - NF 98765 - 03-12-2026 - R$ 334,90.pdf',
    'Demonstrativo CR 017 dezembro 2026/Documentos/02 - CUPOM 01 - 05-12-2026 - R$ 85,40.jpg',
    'Demonstrativo CR 017 dezembro 2026/Índice dos documentos.csv',
  ]);
});
