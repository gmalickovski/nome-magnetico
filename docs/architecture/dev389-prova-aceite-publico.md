# DEV-389 · Endereço do aceite da análise pública

O POST de `/api/teste-bloqueio` recebe o endereço e a escolha. O servidor define o instante antes do preflight e só insere o registro depois da validação. O mesmo insert associa a prova ao ID que segue como `analise_id`. O evento de marketing usa o endereço desse registro e o instante original, inclusive quando o PDF termina no dia seguinte.

- `email` é a chave antispam sem alias e o destino transacional já utilizado pelo PDF.
- `opt_in_email` guarda o endereço validado em minúsculas, sem espaços externos e com o alias, apenas para aceite explícito. Um valor nulo indica falta de prova para o endereço, inclusive em linhas antigas com `opt_in = true`.
- Não há vínculo confiável com um perfil autenticado na rota pública. O webhook pode se perder e atributos de contato podem mudar. Uma coluna na própria linha evita outra tabela, outro período de retenção e a necessidade de reconstruir endereços por aproximação.

## Conferência interna

Para conferir uma entrega, usar o ID, o endereço exato normalizado e o instante UTC do evento. A origem esperada no evento é `analise_gratis`. No banco, a origem detalha o formulário. Exemplo para a versão atual, com parâmetros e sem devolver dados pessoais adicionais.

```sql
SELECT EXISTS (
  SELECT 1 FROM public.free_analyses_leads
  WHERE id = $1::uuid
    AND opt_in IS TRUE
    AND opt_in_email = lower(btrim($2))
    AND opt_in_data = $3::timestamptz
    AND opt_in_origem = 'analise_gratuita_publica'
    AND opt_in_versao = 'analise-gratuita-email-v1'
);
```

Uma prova positiva comprova a escolha naquele instante. Para campanhas, verificar também a situação atual de revogação, bloqueio e confirmação do endereço. Replays e eventos antigos não podem desfazer uma revogação. Nunca atribuir aceite por lista operacional, pela chave antispam ou por outro alias.

## Privacidade e implantação

Manter o campo sob as mesmas políticas de acesso do lead, fora de respostas públicas, telemetria, logs e consultas do PDF. Incluir a prova no atendimento de privacidade de análises sem conta. A exclusão da linha remove a prova. Se a linha for anonimizada, limpar também `opt_in_email`. A política atual não fixa um prazo específico para esse registro. Confirmar o prazo e o processo de descarte antes de promover a mudança.

Em ambiente descartável, aplicar primeiro o schema de leads e as sete colunas da DEV-389 caso ainda não existam. Aplicar a migration aditiva `20261225004500_dev389_free_analysis_opt_in_email.sql` antes do novo app e rodar `scripts/sql/verify-dev389-opt-in-email-test.sql`. A coluna permite voltar ao app anterior sem apagar evidências. Não preencher dados históricos.
