/* Acesso por usuário e senha.
   A senha nunca é guardada: só o resultado do PBKDF2-SHA256 (210.000 iterações, sal aleatório de 16 bytes).
   Funciona no navegador (window.Acesso) e no Node 20+ (module.exports), com o mesmo WebCrypto. */
(function (root) {
  const ITER = 210000;
  const cripto = () => root.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto);
  const b64 = bytes => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); };
  const deB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

  // "  Maria  SILVA " e "maria silva" são o mesmo usuário
  const normalizar = u => String(u || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

  async function derivar(senha, sal, iter) {
    const c = cripto().subtle;
    const k = await c.importKey('raw', new TextEncoder().encode(String(senha).normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    return b64(await c.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, k, 256));
  }

  // registro de um usuário: { usuario, nome, sal, hash, iter }
  async function criar(nome, senha, iter = ITER) {
    const sal = cripto().getRandomValues(new Uint8Array(16));
    return { usuario: normalizar(nome), nome: String(nome).trim(), sal: b64(sal), hash: await derivar(senha, sal, iter), iter };
  }

  // compara em tempo constante para não vazar quantos caracteres batem
  function iguais(a, b) {
    if (a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }

  // devolve o registro do usuário se a senha confere; senão null
  async function verificar(usuarios, nome, senha) {
    const u = (usuarios || []).find(x => x && x.usuario === normalizar(nome));
    if (!u || !senha) return null;
    const h = await derivar(senha, deB64(u.sal), u.iter || ITER);
    return iguais(h, u.hash) ? u : null;
  }

  // regras mínimas para uma senha nova; devolve a mensagem do problema ou ''
  function problemaSenha(s) {
    if (!s || s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
    return '';
  }

  const api = { ITER, normalizar, criar, verificar, problemaSenha };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Acesso = api;
})(typeof window !== 'undefined' ? window : globalThis);
