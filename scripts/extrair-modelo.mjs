// Gera src/modelo.js a partir de um .xlsx do Demonstrativo de despesas.
// Uso: node scripts/extrair-modelo.mjs "caminho/Demonstrativo.xlsx"
// Guarda estrutura, estilos, mesclagens, configuração de impressão e o logotipo (1ª imagem).
// Os dados pessoais (favorecido, CPF, banco, local, número) são apagados: o app preenche pelas Configurações.
import ExcelJS from 'exceljs';
import { readFileSync, writeFileSync } from 'node:fs';

const arq = process.argv[2];
if (!arq) { console.error('Informe o caminho do .xlsx'); process.exit(1); }
const wb = new ExcelJS.Workbook();
await wb.xlsx.load(readFileSync(arq));
const ws = wb.worksheets[0];
const m = ws.model;
const img = ws.getImages()[0];
const media = img ? wb.model.media[Number(img.imageId)] || wb.model.media[0] : null;
const LIMPAR = ['B40', 'B41', 'B42', 'B43', 'E1', 'A4', 'D48', 'D53', 'E3'];
for (const r of m.rows) for (const c of r.cells) {
  if (LIMPAR.includes(c.address)) { delete c.value; c.type = 0; }
  delete c.sharedString;
}
const modelo = {
  cols: m.cols, rows: m.rows, merges: m.merges, pageSetup: m.pageSetup, views: m.views, properties: m.properties,
  logo: media ? {
    base64: Buffer.from(media.buffer).toString('base64'),
    tl: { col: 0.15, row: 0.4 },
    ext: { width: 270, height: 42 },
  } : null,
};
writeFileSync(new URL('../src/modelo.js', import.meta.url),
  '/* Modelo do Demonstrativo de despesas (estrutura, estilos e logotipo), extraído do .xlsx original. */\n' +
  'window.MODELO_DEMONSTRATIVO = ' + JSON.stringify(modelo) + ';\n');
console.log('src/modelo.js atualizado');
