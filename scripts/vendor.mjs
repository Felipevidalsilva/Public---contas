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
// SDK oficial da Anthropic empacotado como módulo ES (usado só no modo GitHub Pages)
await build({
  stdin: { contents: "export { default } from '@anthropic-ai/sdk';", resolveDir: '.' },
  bundle: true, format: 'esm', platform: 'browser', minify: true, outfile: 'vendor/anthropic-sdk.mjs',
});
console.log('vendor ok');
