---
name: demonstrativo-despesas
description: Como o Controle Fiscal monta o Excel "Demonstrativo de despesas" a partir do modelo da empresa: posições das células, numeração, competência, mais de 30 linhas, e como trocar o modelo. Use ao mudar a planilha exportada, o layout, as colunas, o nome do arquivo ou ao receber um novo modelo .xlsx.
---

# Demonstrativo de despesas (Excel)

- `src/modelo.js`: o modelo original em JSON (estilos, larguras, mesclagens, impressão e logotipo).
  O app não carrega o .xlsx porque a página não pode embutir arquivos compactados.
- `src/demonstrativo.js`: `preencherDemonstrativo(ExcelJS, modelo, dados)` devolve o .xlsx.
  Funciona no navegador e no Node (testes em `tests/demonstrativo.test.js`).

## Mapa do modelo (planilha "Demonstrativo")

| Célula | Conteúdo |
|---|---|
| E1 | `Nº 014/2026`: número do relatório fechado; na prévia, o próximo número |
| E3 | data de emissão do demonstrativo (dia da exportação) |
| A4 | `LOCAL: ...` |
| A5:F5 | cabeçalho DATA, TIPO DOC, Nº DOC., DESCRIÇÃO, VALOR, **DATA LANÇ.** (F5 foi acrescentada) |
| linhas 6–35 | 30 lançamentos: data de emissão, NF/CUPOM/COMPROV., número, observação, valor, data de lançamento |
| E36 | `=SUM(E6:E35)` |
| B38 | centro de custo · E39 saldo disponível |
| B40–B43 | Pix, favorecido, banco/tipo, CPF (B40:D42 mesclados) |
| D48 / D53 | Solicitante / Aprovação |

Com mais de 30 lançamentos, o app desfaz as mesclagens do rodapé, insere linhas copiando o
estilo da linha 6, refaz as mesclagens e ajusta a fórmula e a área de impressão. Tudo abaixo
da tabela desce o mesmo número de linhas.

## Identidade visual (função `aplicarIdentidade`)

Cores do logotipo TechPrime: azul-marinho `FF363862` e laranja `FFF37A46`.
Título e Nº em azul; linha do LOCAL com filete laranja; títulos das colunas em faixa azul com
texto branco; linhas zebradas com grade cinza-clara; **Total de despesas** em laranja; rótulos
dos dados bancários em azul; rodapé de impressão "TechPrime Engenharia · Controle Fiscal - FV".
Para mudar cores, altere só a constante `COR`.

## Regras de negócio

- Ordem das linhas: data da aquisição, depois ordem de lançamento.
- Competências: `Fiscal.COMPETENCIAS` (2026-12 a 2027-12).
- Fechamento: cada relatório fechado fica em `config.fechamentos` (`{id, comp, numero, fechado_em, qtd, total}`)
  e cada lançamento recebe `fechamento: <id>` (vazio = em aberto). Pode haver vários por mês.
  Lançamento de relatório fechado não se edita; só o último relatório pode ser reaberto.
  Próximo número: `config.proximo_numero`, sugerido por `Fiscal.proximoRelatorio` (014/2026 → 015/2026; outro ano → 001/ano).
- Cupom e comprovante numerados 01, 02… por competência, cada um com sua sequência, contínua entre os relatórios do mês;
  "Renumerar cupons" refaz só os em aberto, continuando depois dos já fechados.
- Nome do arquivo: `Demonstrativo de despesas Nº 014-2026 - <favorecido> CR - <centro de custo com 3 dígitos> <mês> <ano>.xlsx`
  (em aberto, termina com ` (prévia)`). Data de emissão (E3) = data do fechamento.
- Dados pessoais (favorecido, CPF, banco) nunca ficam no código: vêm das Configurações.

## Trocar o modelo

```bash
npm run modelo -- "caminho/Novo demonstrativo.xlsx"
npm test
```

Se o novo modelo mudar posições (outra linha de total, mais colunas), atualize as constantes
`LINHA_INI`, `LINHAS_MODELO` e as células fixas em `src/demonstrativo.js`, depois os testes.
Confira o resultado abrindo o arquivo exportado no Excel e na visualização de impressão.
