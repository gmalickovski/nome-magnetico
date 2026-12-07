# Proteção do formulário de suporte

Os formulários público e autenticado enviam um campo oculto e o token do Cloudflare Turnstile ao endpoint de contato. Se o campo oculto estiver preenchido, o endpoint responde sucesso sem criar chamado, mensagem, evento ou aviso. Com Turnstile configurado, token ausente ou inválido retorna erro amigável. Indisponibilidade do verificador (inclusive timeout de três segundos) é registrada no Sentry com as tags `fluxo=suporte_contato` e `turnstile=indisponivel`, e o fluxo segue para o limite de três envios por IP em 24 horas.

Configure `PUBLIC_TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY` juntas no ambiente em que a verificação será habilitada. Use as chaves de teste da Cloudflare para homologação. A configuração de produção fica com Infra.

## Fila de saída

A DEV-367 ([PR #246](https://github.com/gmalickovski/nome-magnetico/pull/246)) retorna `skipped_not_configured` sem disparar um alerta quando `N8N_WEBHOOK_SUPPORT` está vazio. O chamado e o evento enfileirado continuam gravados. Após confirmar o processamento por leitura do banco no fluxo n8n atual, Guilherme decide entre esvaziar a variável para parar o envio ao webhook arquivado ou apontá-la para um destino ativo. A cópia SMTP segue controlada por `SUPPORT_DISABLE_LEGACY_SMTP_COPY`.
