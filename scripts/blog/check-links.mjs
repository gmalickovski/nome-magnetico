// Run with the TESTE anon key and the candidate running on localhost.
import { marked } from 'marked';
const teste = 'https://kbqrkkltjvmxomrgsrbc.supabase.co';
const origin = new URL(process.argv[2] ?? 'http://localhost:4321');
if (!['localhost', '127.0.0.1'].includes(origin.hostname)) throw Error('Use o candidato local.');
const key = process.env.PUBLIC_SUPABASE_ANON_KEY;
if (!key) throw Error('Configure a chave pública de TESTE.');
const paths = new Set();
let total = 0;
for (let offset = 0; ; offset += 100) {
  const response = await fetch(teste + '/rest/v1/blog_posts?select=content_markdown&is_published=eq.true&order=id&limit=100&offset=' + offset, {headers: {apikey: key}});
  if (!response.ok) throw Error('Falha ao ler artigos de TESTE: ' + response.status);
  const posts = await response.json();
  for (const post of posts) {
    const html = marked.parse(post.content_markdown ?? '');
    for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
      const url = new URL(match[1], 'https://www.nomemagnetico.com.br/blog/');
      if (['www.nomemagnetico.com.br','nomemagnetico.com.br'].includes(url.hostname) && url.pathname.startsWith('/blog/')) paths.add(url.pathname);
    }
  }
  total += posts.length;
  if (posts.length < 100) break;
}
if (!total) throw Error('Nenhum artigo publicado no TESTE.');
for (const path of [...paths].sort()) {
  const {status} = await fetch(new URL(path, origin), {method: 'HEAD', redirect: 'manual'});
  console.log(status, path);
  if (status !== 200) process.exitCode = 1;
}
console.log(total, 'artigos;', paths.size, 'destinos.');
