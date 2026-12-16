---
name: publicar-controle-fiscal
description: Publica o Controle Fiscal como aplicação web (artifact no claude.ai ou GitHub Pages) e explica onde ficam os dados, inclusive o uso com SharePoint. Use ao publicar uma nova versão, ao configurar o GitHub Pages, ao atualizar as bibliotecas em vendor/ ou quando perguntarem onde o app pode rodar.
---

# Publicar o Controle Fiscal

O app é uma página estática (`index.html`, `src/`, `vendor/`), sem servidor e sem instalação.
Ele detecta sozinho onde está rodando:

| Onde | Leitura dos documentos | Onde ficam os dados |
|---|---|---|
| Artifact no claude.ai | Claude da conta de quem usa (sem chave de API) | banco do artifact + arquivos nos assets |
| GitHub Pages, ou qualquer hospedagem estática | API da Anthropic com a chave do usuário, guardada só no navegador | IndexedDB do navegador (fazer backup JSON) |

## Pacote para a sede

Botão **Pacote para a sede** (`src/pacote.js`): gera um ZIP com a pasta
`Demonstrativo CR <cc> <mês> <ano> - <favorecido>/`, contendo a planilha, a pasta `Documentos/` com
cada arquivo renomeado `NN - TIPO número - dd-mm-aaaa - R$ valor.ext` (NN = linha da planilha)
e `Índice dos documentos.csv`. Testes em `tests/pacote.test.js`.

## Antes de publicar

```bash
npm install
npm run vendor   # copia ExcelJS, pdf.js, jsQR e o SDK da Anthropic para vendor/
npm test
```

## Artifact (claude.ai)

Publicar com `publish_files` (no republish, mesmo `slug` e `base_version` atual) os arquivos:
`index.html`, `src/app.js`, `src/fiscal.js`, `src/demonstrativo.js`, `src/modelo.js`,
`src/pacote.js`, `assets/logo-techprime.png`, `vendor/exceljs.min.js`, `vendor/pdf.min.js`, `vendor/pdf.worker.min.js`, `vendor/jsQR.js`,
`vendor/jszip.min.js`.
O `vendor/anthropic-sdk.mjs` não é usado nesse modo.

Capacidades declaradas (`declare_capabilities`):
`{"sample":{"images":true},"db":{"rules":[{"path":"","read":"view","write":"owner"},{"path":"acesso","read":"owner","write":"owner"}]},"assets":{},"downloads":true,"user":{},"ui":{"claims":"all"}}`.

A regra do `db` faz com que **só o dono grave**. Quem não é o dono entra em modo consulta
(`entrarConsulta` em `src/app.js`): vê a tabela e abre os documentos, sem envio, edição,
configurações ou renumeração.

Login: o dono entra com usuário e senha antes de os dados carregarem (`exigirLogin`).
O documento `acesso/usuarios` guarda `{usuarios:[{usuario, nome, sal, hash, iter}]}` (PBKDF2-SHA256,
`src/acesso.js`) e só o dono lê. Nunca grave a senha em texto, no código ou no GitHub.
Para redefinir uma senha esquecida, gere um registro novo com `Acesso.criar` no Node e grave
com `db_write` em `acesso/usuarios`. Quem consulta (sede) não passa pelo login.

## Compartilhar com a sede (só consulta)

No claude.ai, botão Compartilhar do app: convide as pessoas da sede por e-mail como
**Leitor (Viewer)**. Nunca como Editor: um Editor pode publicar outra versão da página.
Leitores de fora da organização precisam entrar com uma conta Claude e não podem baixar
arquivos; para eles, envie o **Pacote para a sede** (ZIP).

Dados no banco: coleção `lancamentos` (um documento por lançamento) e `config/geral`.

## GitHub Pages

1. Crie um repositório e envie o projeto, incluindo a pasta `vendor/`.
2. Settings → Pages → Source: "Deploy from a branch", branch `main`, pasta `/ (root)`.
3. Abra `https://<usuario>.github.io/<repositorio>/`, vá em Configurações e informe a
   chave da API (platform.claude.com, com limite de gastos definido).

A chave fica no `localStorage` do navegador e é enviada só para api.anthropic.com. Por isso
use repositório **privado** com Pages restrito, ou mantenha o link só com você.

## SharePoint

O SharePoint Online não executa páginas HTML com script enviadas para bibliotecas (ele baixa o
arquivo em vez de abrir). Use o SharePoint para **guardar** os Excel exportados e os backups
JSON, e abra o app pelo claude.ai ou pelo GitHub Pages. Para incorporar o app numa página do
SharePoint, use a web part "Incorporar" com o link do GitHub Pages, se o administrador permitir
o domínio.

## Atualizar bibliotecas

Mude as versões em `package.json` (prefira versões publicadas há pelo menos duas semanas),
rode `npm install && npm run vendor && npm test` e teste uma foto e um PDF no navegador.
