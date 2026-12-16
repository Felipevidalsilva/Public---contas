const test = require('node:test');
const assert = require('node:assert');
const A = require('../src/acesso.js');

test('senha confere só com o hash, nunca guardada em texto', async () => {
  const reg = await A.criar('Usuario Teste', 'Senha-de-teste-123', 1000);
  assert.equal(reg.usuario, 'usuario teste');
  assert.ok(!JSON.stringify(reg).includes('Senha-de-teste-123'));
  assert.ok(await A.verificar([reg], '  usuario   TESTE ', 'Senha-de-teste-123'));
  assert.equal(await A.verificar([reg], 'Usuario Teste', 'senha-de-teste-123'), null);
  assert.equal(await A.verificar([reg], 'Outro', 'Senha-de-teste-123'), null);
  assert.equal(await A.verificar([reg], 'Usuario Teste', ''), null);
});

test('cada registro tem sal próprio', async () => {
  const a = await A.criar('x', 'abc12345', 1000), b = await A.criar('x', 'abc12345', 1000);
  assert.notEqual(a.sal, b.sal); assert.notEqual(a.hash, b.hash);
});

test('regras de senha nova', () => {
  assert.ok(A.problemaSenha('curta1'));
  assert.ok(A.problemaSenha('somenteletras'));
  assert.equal(A.problemaSenha('letras123'), '');
});
