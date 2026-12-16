const test = require('node:test');
const assert = require('node:assert');
const F = require('../src/fiscal.js');

function chave(modelo, numero, tpEmis = '1') {
  const c43 = '35' + '2612' + '12345678000195' + modelo + '001' + String(numero).padStart(9, '0') + tpEmis + '12345678';
  return c43 + F.dvChave(c43);
}

test('lê chave de NFC-e e calcula o dígito', () => {
  const k = F.lerChave(chave('65', 4321));
  assert.equal(k.tipo, 'CUPOM'); assert.equal(k.numero, '4321'); assert.equal(k.mes, 12); assert.equal(k.ano, 2026);
  assert.equal(k.cnpj_formatado, '12.345.678/0001-95');
  const c = chave('65', 4321), errado = c.slice(0, 43) + ((Number(c[43]) + 1) % 10);
  assert.equal(F.lerChave(errado), null); // dígito verificador inválido é recusado
});

test('lê chave de NF-e impressa em blocos', () => {
  const c = chave('55', 98765);
  const k = F.acharChave('CHAVE DE ACESSO ' + c.match(/.{4}/g).join(' '));
  assert.equal(k.tipo, 'NF'); assert.equal(k.numero, '98765');
});

test('QR de NFC-e online traz a chave', () => {
  const q = F.lerQr('https://www.nfce.fazenda.sp.gov.br/qrcode?p=' + chave('65', 12) + '|2|1|1|ABCDEF');
  assert.equal(q.chave.numero, '12'); assert.equal(q.data, undefined);
});

test('QR de NFC-e em contingência traz dia e valor', () => {
  const q = F.lerQr('http://x/qrcode?p=' + chave('65', 12, '9') + '|2|1|05|85.40|aa|1|hash');
  assert.equal(q.data, '2026-12-05'); assert.equal(q.valor, 85.4);
});

test('QR de CF-e SAT traz data e valor', () => {
  const q = F.lerQr(chave('59', 77) + '|20261203101500|120.00||assinatura');
  assert.equal(q.data, '2026-12-03'); assert.equal(q.valor, 120); assert.equal(q.chave.tipo, 'CUPOM');
});

test('consolida leitura com QR e normaliza números e datas', () => {
  const r = F.consolidar({ tipo: 'NF', data_aquisicao: '02/12/2026', valor_total: '1.234,56', numero_nf: '000123', sugestao_descricao: 'Cimento' }, null);
  assert.equal(r.data_aquisicao, '2026-12-02'); assert.equal(r.valor, 1234.56); assert.equal(r.numero_nf, '123');
  const q = F.lerQr(chave('59', 77) + '|20261203101500|120.00||x');
  const r2 = F.consolidar({ tipo: 'NF', data_aquisicao: '2026-12-09', valor_total: 99, numero_nf: '5' }, q);
  assert.equal(r2.tipo, 'CUPOM'); assert.equal(r2.valor, 120); assert.equal(r2.data_aquisicao, '2026-12-03'); assert.equal(r2.numero_nf, null);
});

test('numeração de cupons por competência', () => {
  const l = [{ comp: '2026-12', tipo: 'CUPOM', numero: '01' }, { comp: '2026-12', tipo: 'CUPOM', numero: '02' },
    { comp: '2026-12', tipo: 'NF', numero: '999' }, { comp: '2026-11', tipo: 'CUPOM', numero: '07' }];
  assert.equal(F.proximoCupom(l, '2026-12'), '03');
  assert.equal(F.proximoCupom(l, '2027-01'), '01');
  assert.equal(F.proximoNumero(l, '2026-12', 'COMPROVANTE'), '01'); // sequência própria
});

test('comprovante bancário não leva número de NF', () => {
  const r = F.consolidar({ tipo: 'COMPROVANTE', modelo: 'Pix', data_aquisicao: '2026-12-10', valor_total: 250, numero_nf: '123' }, null);
  assert.equal(r.tipo, 'COMPROVANTE'); assert.equal(r.numero_nf, null); assert.equal(r.valor, 250);
});

test('detecta duplicidade', () => {
  const l = [{ chave: 'A', valor: 10, data_aquisicao: '2026-12-01', cnpj: '1' }];
  assert.ok(F.duplicado(l, { chave: 'A' }));
  assert.ok(F.duplicado(l, { valor: 10, data_aquisicao: '2026-12-01', cnpj: '1' }));
  assert.equal(F.duplicado(l, { valor: 11, data_aquisicao: '2026-12-01', cnpj: '1' }), null);
});

test('competências de dezembro de 2026 a dezembro de 2027', () => {
  assert.equal(F.COMPETENCIAS.length, 13);
  assert.equal(F.COMPETENCIAS[0], '2026-12'); assert.equal(F.COMPETENCIAS[1], '2027-01'); assert.equal(F.COMPETENCIAS[12], '2027-12');
  assert.equal(F.competenciaInicial('2026-12-16'), '2026-12');
  assert.equal(F.competenciaInicial('2027-05-02'), '2027-05');
  assert.equal(F.competenciaInicial('2026-03-01'), '2026-12');
  assert.equal(F.competenciaInicial('2028-02-01'), '2027-12');
});

test('número do próximo relatório', () => {
  assert.equal(F.proximoRelatorio('014/2026', '2026-12'), '015/2026');
  assert.equal(F.proximoRelatorio('099/2026', '2026-12'), '100/2026');
  assert.equal(F.proximoRelatorio('021/2026', '2027-01'), '001/2027');
  assert.equal(F.proximoRelatorio('', '2027-03'), '001/2027');
  assert.equal(F.proximoRelatorio('7', '2027-03'), '8');
});
