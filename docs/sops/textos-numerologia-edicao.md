# SOP · Textos da numerologia (DEV-362)

PDFs, páginas de resultado e painéis do chat leem os textos de significado de `public.textos_numerologia`. Os textos no código são **reserva**.

> **Atenção:** onde existe linha publicada no banco, **mudar o texto só no código não muda o produto**. Mude no banco. Para manter a reserva em dia, repita a mudança no código.

Desde 30/11/2026 o banco está ativo **em produção**: editar uma linha publicada muda o produto em até 10 minutos. Produção só com OK do dono do produto, e texto novo precisa da aprovação do dono do método.

Textos de interface continuam no código (seção 11 do documento de arquitetura). A mesma seção mostra em que campo fica cada texto da estrela e dos triângulos.

## Como o servidor aplica

- `src/backend/textos/textos-service.ts`: lê as linhas publicadas, com cache de 10 minutos (30 segundos após erro). Sem banco, valem os últimos textos lidos ou os do código.
- `aplicar-textos.ts` troca o conteúdo dos mapas de texto que PDFs, páginas e funções já usam.
- O banco só troca textos de **chaves que já existem no código**. Os cálculos usam essas chaves.
- Exceção: público `artistico` nas categorias `destino`, `expressao`, `motivacao`, `impressao`, `missao` e `arcano`. Uma linha nova com `texto` passa a valer no PDF do nome artístico; sem ela, vale o texto geral. Hoje o PDF usa esses textos no Destino, nos cards dos cinco números e no arcano da Parte 2.
- Campo `titulo`, `resumo` ou `texto` vazio mantém o texto do código. `blocos` fora do formato faz a linha ser ignorada, com aviso no log.
- Análises salvas: a cópia de título e descrição é trocada, na leitura, pelo texto publicado atual. A análise no banco não é alterada.

**Código novo que monte PDF, página ou e-mail** com esses textos chama `await atualizarTextos()` antes e usa `comTextosAtuais(analise)` nas análises salvas. Rota nova sob `/api/` entra em `src/backend/textos/rotas.ts` (as telas `/app` já estão cobertas).

**Painéis montados no navegador** (bebê, nome artístico, estrela e triângulos) recebem os textos por `GET /api/textos` (a estrela e os triângulos, com `publico=geral`, pelo hook `useLeituraTelas`). Categoria nova usada por um painel entra em `src/backend/textos/pacote-painel.ts`. Uma mudança publicada aparece no painel ao recarregar a página.

## Editar

Por agente, via Supabase MCP, primeiro no TESTE (`kbqrkkltjvmxomrgsrbc`). Produção (`bhxneaeuhybtucmbmpvg`) só com OK explícito.

Preparar sem publicar:

```sql
update public.textos_numerologia
set rascunho = jsonb_build_object('texto', 'Novo texto…')
where categoria = 'destino' and chave = '1' and publico = 'geral';
```

Publicar o que foi aprovado:

```sql
update public.textos_numerologia
set texto = rascunho->>'texto', rascunho = null, origem = 'novo'
where categoria = 'destino' and chave = '1' and publico = 'geral' and rascunho ? 'texto';
```

A versão sobe sozinha e fica no histórico. Nunca apague linhas: use `publicado = false` (volta o texto do código).

Voltar uma versão: copie `conteudo` de `textos_numerologia_historico` para os campos da linha.

Antes de publicar, confira as regras de conteúdo (`src/backend/textos/regras-texto.ts` e a seção 6 de [`dev-362-banco-de-textos.md`](../architecture/dev-362-banco-de-textos.md)).

## Conferir

Compara o banco TESTE com o código (com o `.env` do cofre TESTE). Depois que os textos novos forem publicados, as diferenças são esperadas.

```powershell
npx tsx --env-file=.env scripts/textos-sync.mts --verificar
```
