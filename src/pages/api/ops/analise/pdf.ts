import { z } from 'zod';
import { analystRoute } from '@/backend/ops/analyst-route';
import { opsJson } from '@/backend/security/opsGate';
import { generateAnalysisPdf } from '../../generate-pdf';

export const GET = analystRoute((context) => {
  if (!z.string().uuid().safeParse(context.url.searchParams.get('id')).success) {
    return opsJson({ error: 'ID da análise inválido' }, 400);
  }
  return generateAnalysisPdf(context, { analystOnly: true });
});
