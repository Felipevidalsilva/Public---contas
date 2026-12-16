# Controle Fiscal (TechPrime Engenharia)

Aplicação web para lançar notas fiscais, cupons e comprovantes (Pix, depósito, transferência)
a partir de fotos ou PDFs e gerar o **Demonstrativo de despesas** em Excel, com o pacote de
documentos numerados para enviar à sede.

**Abrir o app:** https://felipevidalsilva.github.io/Public---contas/

Nada para instalar: funciona no navegador do computador ou do celular.

## Como começar (uma vez só)

1. **Crie a sua chave de leitura** em https://platform.claude.com:
   crie a conta, compre US$ 5 de crédito (Settings › Billing), defina um limite de gasto
   (Settings › Limits) e crie a chave em API keys › Create key. A chave começa com `sk-ant-`.
2. **Abra o app** pelo link acima e crie o seu usuário e senha.
3. Em **Configurações**, preencha os seus dados (local, centro de custo, Pix, favorecido,
   banco, CPF, solicitante, aprovação, nº do próximo relatório) e cole a chave.

## Todo mês

1. Envie as fotos ou PDFs (no celular dá para tirar a foto na hora).
2. A data de emissão e o valor são lidos sozinhos. Toque em **Pagamento**, **Depósito** ou **Outros**.
3. Confira a tabela. Para corrigir, clique na linha.
4. Clique em **Fechar relatório**: baixa um ZIP com a planilha e os documentos numerados.
   Anexe o ZIP no e-mail para a sede.

## Privacidade

- Cada pessoa usa a própria chave e os próprios dados.
- Os lançamentos, as fotos e as configurações ficam **só no navegador de quem usa**
  (nada vai para este repositório nem para outra pessoa). Use sempre o mesmo navegador
  e faça backup em Configurações › Baixar backup.
- A foto do documento é enviada apenas para a leitura automática, com a chave de quem usa.
- A senha não é guardada: o app guarda só uma impressão (hash) dela.

## Desenvolvimento

Página estática: `index.html` + `src/*.js` + `vendor/`. Testes: `npm test`.
