import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { renderizar } from './documento';
import { exemplo } from './snapshot';

if (process.env.NODE_ENV !== 'development' || !process.argv.includes('--amostra-local')) {
  throw new Error('Prévia desativada');
}
const { html, pdf } = await renderizar(exemplo);
const js = ts.transpileModule(readFileSync(new URL('./leitor.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const host = '127.0.0.1:4516';
createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'none'; base-uri 'none'");
  if (req.method !== 'GET' || req.headers.host !== host ||
    ['cross-site', 'same-site'].includes(String(req.headers['sec-fetch-site']))) {
    return res.writeHead(404).end();
  }
  switch (req.url) {
    case '/': return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    case '/leitor.js': return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(js);
    case '/amostra.pdf': return res.writeHead(200, {
      'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="amostra.pdf"',
    }).end(pdf);
    default: return res.writeHead(404).end();
  }
}).listen(4516, '127.0.0.1', () => console.log('http://' + host));
