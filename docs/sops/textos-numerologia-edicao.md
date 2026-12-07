# SOP · Textos da numerologia (DEV-362)

PDFs, páginas de resultado e painéis do chat leem os textos de significado de `public.textos_numerologia`. Os textos no código são **reserva**.

> **Atenção:** onde existe linha publicada no banco, **mudar o texto só no código não muda o produto**. Mude no banco. Para manter a reserva em dia, repita a mudança no código.

Desde 30/11/2026 o banco está ativo **em produção**: com leituras bem-sucedidas, uma edição publicada pode levar até 10 minutos para aparecer no produto. Produção só com OK do dono do produto, e texto novo precisa da aprovação do dono do método.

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

Para conferir a fase 5 em TESTE, entre no painel staff e abra **Textos da numerologia** (`/textos`).
Filtre por público, categoria e chave; abra uma leitura. Título, resumo e texto completo ficam no
editor. Os demais campos da leitura são avançados e precisam manter o formato da categoria.

1. Edite uma leitura de fixture, salve um **rascunho** e reabra para conferir a persistência.
   O texto publicado continua igual. A prévia é editorial, não é uma prévia do PDF.
2. Confira o rascunho, escolha **Revisar para publicar** e depois **Publicar versão**.
   Gere um novo PDF e recarregue o painel que usa a leitura. Registre a versão e a evidência.
3. Em **Histórico de versões**, restaure a anterior **como rascunho**, confira e publique.
   A versão restaurada não apaga o histórico; quando o conteúdo muda, ele ganha um novo número.
   Versões antigas ainda passam pelas regras de conteúdo atuais antes de voltar ao produto.

Sem migration: as duas tabelas e os triggers existentes são reutilizados. Uma edição concorrente
retorna conflito e não sobrescreve o texto. Publicar ou despublicar invalida o cache do processo que recebeu a ação. O PM2 usa dois processos, cada um com cache próprio. Com o banco disponível, o outro processo pode servir o texto anterior por até 10 minutos. Se a leitura falhar, o processo pode manter o último texto carregado até a próxima leitura bem-sucedida, mesmo depois desses 10 minutos. Não há criação ou exclusão de chaves pelo editor.
A aprovação editorial e a autorização de produção continuam obrigatórias.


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

No editor **Textos**, abra a ficha publicada, escolha **Despublicar** e confirme. Após a atualização do cache, o painel e os novos PDFs passam a usar a reserva do código. Para voltar, restaure uma versão do histórico como rascunho, revise e publique.
