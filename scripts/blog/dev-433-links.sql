-- Revisar no TESTE antes da aplicação editorial. Reexecução não modifica artigos já corrigidos.
UPDATE public.blog_posts
SET content_markdown = replace(content_markdown,
  '/blog/bloqueio-333-numerologia-expressao-criatividade)',
  '/glossario/bloqueio-333)')
WHERE is_published AND slug IN (
  'bloqueios-vibracionais-ciencia-sequencias-numerologicas',
  'tesla-3-6-9-numerologia-cabalistica-universo'
) AND strpos(content_markdown, '/blog/bloqueio-333-numerologia-expressao-criatividade)') > 0;
