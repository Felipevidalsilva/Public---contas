# Controle Fiscal - FV (TechPrime Engenharia)

Identidade visual: azul-marinho `#363862` e laranja `#F37A46` (cores do logotipo,
`assets/logo-techprime.png`). Use as duas no app e na planilha.

Página estática (sem build, sem servidor): `index.html` + `src/*.js` + `vendor/`.
Idioma do código, da interface e dos textos: português do Brasil.

- Antes de mudar leitura de documentos: skill `leitura-documentos-fiscais`.
- Antes de mudar o Excel exportado: skill `demonstrativo-despesas`.
- Para publicar: skill `publicar-controle-fiscal`.
- Rode `npm test` depois de qualquer mudança em `src/fiscal.js`, `src/acesso.js` ou `src/demonstrativo.js`.
- Nunca coloque dados pessoais (CPF, nomes, contas) no código ou nos testes.
- Nunca coloque senhas no código, nos testes ou no GitHub: só o hash (`src/acesso.js`) no banco do app.
- A leitura nunca inventa data ou valor: campo não lido fica vazio e o usuário preenche.
