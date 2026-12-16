// Copia as bibliotecas usadas pelo navegador para ./vendor (sem CDN, funciona offline e no GitHub Pages).
import { copyFileSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';
mkdirSync('vendor', { recursive: true });
const c = (de, para) => copyFileSync(new URL('../node_modules/' + de, import.meta.url), new URL('../vendor/' + para, import.meta.url));
c('exceljs/dist/exceljs.min.js', 'exceljs.min.js');
c('pdfjs-dist/legacy/build/pdf.min.js', 'pdf.min.js');
c('pdfjs-dist/legacy/build/pdf.worker.min.js', 'pdf.worker.min.js');
c('jsqr/dist/jsQR.js', 'jsQR.js');
c('jszip/dist/jszip.min.js', 'jszip.min.js');
// Leitura gratuita (OCR no navegador): Tesseract, núcleos LSTM e dicionário em português
mkdirSync('vendor/tesseract/core', { recursive: true }); mkdirSync('vendor/tesseract/lang', { recursive: true });
c('tesseract.js/dist/tesseract.min.js', 'tesseract/tesseract.min.js');
c('tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js');
for (const n of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) c(`tesseract.js-core/tesseract-core-${n}.wasm.js`, `tesseract/core/tesseract-core-${n}.wasm.js`);
c('@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz', 'tesseract/lang/por.traineddata.gz');
// SDK oficial da Anthropic empacotado como módulo ES (usado só no modo GitHub Pages)
await build({
  stdin: { contents: "export { default } from '@anthropic-ai/sdk';", resolveDir: '.' },
  bundle: true, format: 'esm', platform: 'browser', minify: true, outfile: 'vendor/anthropic-sdk.mjs',
});
console.log('vendor ok');
