# Controle Fiscal (TechPrime Engenharia)

Aplicação web para lançar notas fiscais, cupons e comprovantes (Pix, depósito, transferência)
a partir de fotos ou PDFs e gerar o **Demonstrativo de despesas** em Excel, com o pacote de
documentos numerados para enviar à sede.

**Abrir o app:** https://felipevidalsilva.github.io/Public---contas/

Nada para instalar: funciona no navegador do computador ou do celular.

## Como começar (uma vez só)

1. **Abra o app** pelo link acima e crie o seu usuário e senha.
2. Em **Configurações**, preencha os seus dados (local, centro de custo, Pix, favorecido,
   banco, CPF, solicitante, aprovação, nº do próximo relatório).

Pronto: a leitura é **gratuita** e acontece no seu próprio navegador.

### Leitura gratuita × leitura com chave (opcional)

| | Gratuita (padrão) | Com chave da Anthropic (opcional) |
|---|---|---|
| Custo | Nenhum | Pago: cerca de US$ 0,05 por documento |
| Cupom com QR code | Lê data e valor pelo QR | Lê tudo |
| PDF de nota (DANFE) | Lê pelo texto do PDF | Lê tudo |
| Foto de cupom ou comprovante | Lê o texto da foto (OCR); pode errar em foto escura, torta ou amassada | Mais preciso |
| O que você faz | **Confere** a data e o valor (vêm preenchidos) | Só escolhe a observação |

Para usar a leitura com chave: crie a conta em https://platform.claude.com, compre crédito
(Settings › Billing), defina um limite de gasto (Settings › Limits), crie a chave em
API keys › Create key (começa com `sk-ant-`) e cole em Configurações. Se a chave falhar
(sem crédito, inválida), o app volta sozinho para a leitura gratuita.

Dicas para a leitura gratuita: foto de frente, com boa luz, o cupom inteiro e esticado.
Quando der, use o PDF da nota em vez da foto.

## Todo mês

1. Envie as fotos ou PDFs (no celular dá para tirar a foto na hora).
2. A data de emissão e o valor são lidos sozinhos. Na leitura gratuita, confira os dois.
   Toque em **Pagamento**, **Depósito** ou **Outros**.
3. Confira a tabela. Para corrigir, clique na linha.
4. Clique em **Fechar relatório**: baixa um ZIP com a planilha e os documentos numerados.
   Anexe o ZIP no e-mail para a sede.

## Privacidade

- Cada pessoa usa os próprios dados (e a própria chave, se usar a leitura com chave).
- Os lançamentos, as fotos e as configurações ficam **só no navegador de quem usa**
  (nada vai para este repositório nem para outra pessoa). Use sempre o mesmo navegador
  e faça backup em Configurações › Baixar backup.
- Na leitura gratuita, a foto **não sai do seu aparelho**: a leitura é feita no navegador.
- Com chave, a foto é enviada só para a leitura automática, com a chave de quem usa.
- A senha não é guardada: o app guarda só uma impressão (hash) dela.

## Desenvolvimento

Página estática: `index.html` + `src/*.js` + `vendor/`. Testes: `npm test`.
A leitura gratuita usa `Fiscal.lerTexto` (`src/fiscal.js`) e o OCR Tesseract.js em `vendor/tesseract/` (licença Apache 2.0).
