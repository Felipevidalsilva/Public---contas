---
name: leitura-documentos-fiscais
description: Regras para ler notas fiscais, cupons (NF-e/DANFE, NFS-e, NFC-e, CF-e SAT, cupom ECF) e comprovantes bancários (Pix, depósito, transferência, boleto pago) a partir de fotos e PDFs no Controle Fiscal. Use ao mudar o que é extraído, o prompt de leitura, a leitura do QR code ou da chave de acesso, a detecção de duplicidade, ou ao investigar uma leitura errada.
---

# Leitura de documentos fiscais

Código: `src/fiscal.js` (regras puras, testadas em `tests/fiscal.test.js`) e as funções
`prepararImagem`, `prepararPdf`, `leitorClaude` e `leitorApi` em `src/app.js`.

## Ordem de confiança dos dados

1. **QR code** do cupom (lido no navegador com jsQR). É a fonte mais confiável.
   - CF-e SAT: `chave|AAAAMMDDhhmmss|valor|CPF|assinatura`, com **data e valor**.
   - NFC-e em contingência (dígito 35 da chave = 9): `p=chave|2|amb|dia|valor|...`, com dia e valor.
   - NFC-e normal: `p=chave|2|amb|idCSC|hash`, só com a chave (número, CNPJ, ano/mês).
2. **Chave de acesso** de 44 dígitos (QR, texto do PDF ou impressa). `lerChave` valida o dígito
   verificador (módulo 11) e devolve UF, ano/mês, CNPJ, modelo, série e número.
   Modelo 55 ou 57 → `NF`; 65 ou 59 → `CUPOM`.
   Comprovantes bancários não têm chave: o tipo `COMPROVANTE` vem só da leitura.
3. **Leitura do Claude** (imagem + texto do PDF), com o esquema `ESQUEMA`.

`consolidar(leitura, qr)` junta tudo nessa ordem. Quando o mês da data lida não bate com
o mês da chave, grava um aviso em `observacao` em vez de trocar a data.

## Regras do prompt (`instrucoes`)

- Data = **data de emissão** (nunca vencimento, autorização ou impressão), devolvida como AAAA-MM-DD.
- Valor = total pago já com desconto. Nunca troco, valor recebido, subtotal ou tributos.
- O que não estiver legível vira `null`. **Nunca inventar.** O app mostra o campo em vermelho
  e pede só esse dado.
- Em comprovante bancário: data = dia da operação, valor = valor transferido/pago/depositado
  (nunca saldo), fornecedor = favorecido.
- `sugestao_descricao` não aparece na tela: o único campo do usuário é a **observação**,
  com botões rápidos Pagamento, Depósito e Outros (vira a DESCRIÇÃO no Excel).

## Imagens

- A foto é reduzida para no máximo 2400 px e enviada em JPEG. O Claude no artifact reduz
  cada imagem para cerca de 1,2 MP, então em cupom comprido (altura/largura > 1,7) o app
  envia também as duas metades ampliadas, se o limite de imagens permitir.
- PDF: o texto de até 3 páginas vai no prompt; as páginas viram imagens e são procuradas
  por QR code e chave de acesso. No modo API, o PDF original vai como bloco `document`.

## Numeração e duplicidade

- Cupom e comprovante: sequências próprias 01, 02, 03… por competência (`proximoNumero(lancs, comp, tipo)`).
  NF: número da própria nota.
- `duplicado` considera a mesma chave de acesso, ou o mesmo valor e data com o mesmo CNPJ ou número.

## Leitura gratuita (sem chave)

Sem chave da API, `leitorAuto` (em `src/app.js`) usa `leitorLocal`:
QR code primeiro; se faltar data ou valor, o texto do PDF ou o OCR da foto
(Tesseract.js em `vendor/tesseract/`, idioma `por`, roda no navegador) vai para
`Fiscal.lerTexto`. Ele procura rótulos (VALOR A PAGAR, VALOR TOTAL DA NOTA, VALOR TOTAL,
TOTAL R$, Valor do Pix…), ignora troco, tributos e desconto, e devolve `null` no que não achar.
Tudo que vem do texto fica marcado `conferir`: a data e o valor aparecem preenchidos, mas
editáveis, com o aviso para conferir. Com chave, se a API falhar, cai na leitura gratuita.
Novos rótulos: acrescente em `ROTULOS_VALOR` e um caso em `tests/leitura-gratuita.test.js`.

## Como testar

```bash
npm test
```

Para um caso real que leu errado: guarde a foto (sem dados sensíveis) em `tests/casos/`,
anote o resultado esperado e acrescente um teste de `consolidar` com a leitura obtida.
Ao mudar o prompt, teste com pelo menos um cupom térmico, uma NFC-e com QR, um DANFE em
PDF e uma foto ruim.
