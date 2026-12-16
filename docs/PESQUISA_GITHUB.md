# Pesquisa: projetos mais usados no GitHub para ler cupons e notas

Levantamento feito em 16/12/2026 pela API de busca do GitHub (estrelas na data).

## Reconhecimento de texto (OCR) e leitura de documentos

| Projeto | Estrelas | O que é | Usado aqui? |
|---|---:|---|---|
| [PaddlePaddle/PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) | 94.540 | OCR de alta precisão em Python, precisa de servidor | Não: exige servidor e GPU/CPU dedicada |
| [naptha/tesseract.js](https://github.com/naptha/tesseract.js) | 38.903 | Tesseract compilado para o navegador | Não: é o mesmo motor da versão local, que leu mal os cupons |
| [getomni-ai/zerox](https://github.com/getomni-ai/zerox) | 12.245 | OCR de documentos usando modelos de visão (LLM) | Ideia usada: leitura por modelo de visão |
| [mindee/doctr](https://github.com/mindee/doctr) | 6.470 | OCR com deep learning em Python | Não: precisa de servidor |
| [invoice-x/invoice2data](https://github.com/invoice-x/invoice2data) | 2.268 | Extração de faturas por modelos (templates) | Não: precisa de um template por fornecedor |
| [ReceiptManager/receipt-parser-legacy](https://github.com/ReceiptManager/receipt-parser-legacy) | 854 | Leitor de cupom de supermercado com Tesseract | Não: mesma limitação do Tesseract |
| [bhimrazy/receipt-ocr](https://github.com/bhimrazy/receipt-ocr) | 773 | Foto de cupom → JSON com modelos de visão | Ideia usada: esquema JSON + modelo de visão |

## Bibliotecas de navegador (usadas no app)

| Projeto | Estrelas | Para quê |
|---|---:|---|
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | 54.291 | Ler texto e desenhar as páginas de PDFs |
| [SheetJS/sheetjs](https://github.com/SheetJS/sheetjs) | 36.339 | Planilhas (alternativa; sem estilos na versão gratuita) |
| [exceljs/exceljs](https://github.com/exceljs/exceljs) | 15.533 | **Usado**: gera o .xlsx com bordas, fontes, logotipo e fórmulas do modelo |
| [mebjas/html5-qrcode](https://github.com/mebjas/html5-qrcode) | 6.261 | Leitor de QR pela câmera (alternativa) |
| [cozmo/jsQR](https://github.com/cozmo/jsQR) | 4.055 | **Usado**: lê o QR code do cupom na própria foto |
| [zxing-js/library](https://github.com/zxing-js/library) | 2.953 | Códigos de barras e QR (alternativa) |

## Específicos do Brasil (NFC-e / cupom fiscal)

Projetos pequenos (menos de 20 estrelas), como
[alexandresanlim/dot-net-qr-leitura-doc-fiscal](https://github.com/alexandresanlim/dot-net-qr-leitura-doc-fiscal),
que leem o QR code da NFC-e e consultam a SEFAZ. A consulta à SEFAZ não funciona direto do
navegador (bloqueio de CORS e captcha), então o app usa só o que o QR e a chave de acesso
trazem: CNPJ, modelo, número e mês, e no CF-e SAT também data e valor.

## Conclusão

A versão local usava Tesseract, que falha com cupom térmico (letra pequena, papel curvado,
baixo contraste). A combinação escolhida é a que os projetos recentes mais usam:

1. **Modelo de visão (Claude)** para ler a foto ou o PDF e devolver JSON validado.
2. **QR code e chave de acesso** para confirmar número, CNPJ, tipo e, quando existir, data e valor.
3. **ExcelJS** para preencher o modelo oficial do Demonstrativo de despesas.

Tudo roda no navegador: nada para instalar.
