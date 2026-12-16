// Leitura gratuita: extrai data, valor e dados do texto (PDF ou OCR). Textos fictícios.
const test = require('node:test');
const assert = require('node:assert');
const F = require('../src/fiscal.js');

test('cupom NFC-e: valor a pagar, data de emissão e CNPJ; ignora troco e tributos', () => {
  const r = F.lerTexto(`MERCADO EXEMPLO LTDA
CNPJ: 11.222.333/0001-81
Documento Auxiliar da Nota Fiscal de Consumidor Eletronica
1 DETERGENTE 2 x 3,50 7,00
QTD. TOTAL DE ITENS 4
Tributos aprox. R$ 12,30
VALOR TOTAL R$ 85,40
Dinheiro 100,00
Troco 14,60
Emissao: 05/12/2026 14:30:00`);
  assert.equal(r.tipo, 'CUPOM');
  assert.equal(r.modelo, 'NFC-e');
  assert.equal(r.valor_total, 85.4);
  assert.equal(r.data_aquisicao, '2026-12-05');
  assert.equal(r.cnpj, '11222333000181');
  assert.equal(r.legivel, true);
});

test('DANFE em PDF: total da nota, número e data de emissão', () => {
  const r = F.lerTexto('DANFE DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA NF-e Nº 000.098.765 SÉRIE 001 ' +
    'CNPJ 12.345.678/0001-95 DATA DA EMISSÃO 03/12/2026 BASE DE CÁLCULO DO ICMS 300,00 ' +
    'VALOR TOTAL DOS PRODUTOS 334,90 VALOR TOTAL DA NOTA 1.334,90');
  assert.equal(r.tipo, 'NF');
  assert.equal(r.valor_total, 1334.9);
  assert.equal(r.numero_nf, '98765');
  assert.equal(r.data_aquisicao, '2026-12-03');
});

test('comprovante Pix: valor, data por extenso e favorecido', () => {
  const r = F.lerTexto(`Comprovante de transferência Pix
Valor R$ 250,00
Data 10 dez 2026 - 09:15
Para Locadora Exemplo Ltda`);
  assert.equal(r.tipo, 'COMPROVANTE');
  assert.equal(r.valor_total, 250);
  assert.equal(r.data_aquisicao, '2026-12-10');
  assert.equal(r.fornecedor, 'Locadora Exemplo Ltda');
});

test('OCR com vírgula virando ponto e data com espaços', () => {
  const r = F.lerTexto('PADARIA EXEMPLO\nCupom Fiscal\nTOTAL R$ 23.50\nData: 07 / 12 / 2026');
  assert.equal(r.valor_total, 23.5);
  assert.equal(r.data_aquisicao, '2026-12-07');
});

test('texto sem dados: nada é inventado', () => {
  const r = F.lerTexto('foto borrada sem nada legivel aqui');
  assert.equal(r.legivel, false);
  assert.equal(r.valor_total, null);
  assert.equal(r.data_aquisicao, null);
  assert.equal(F.lerTexto('').legivel, false);
});

test('CNPJ com dígito errado é ignorado', () => {
  assert.equal(F.cnpjValido('11222333000181'), true);
  assert.equal(F.cnpjValido('11222333000182'), false);
});
