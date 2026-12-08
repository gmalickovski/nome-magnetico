import { z } from 'zod';
import { AVOID_OPTIONS, KEEP_OPTIONS, cleanPreference } from '../../shared/interactive-engine/name-preferences';

const options = (labels: Record<string, string>, none: string) => z.array(z.string().refine(id => Object.hasOwn(labels, id)))
  .max(Object.keys(labels).length).refine(ids => !ids.includes(none) || ids.length === 1);
export const namePreferencesSchema = z.object({
  manter: options(KEEP_OPTIONS, 'nada_manter').optional(),
  evitar: options(AVOID_OPTIONS, 'nada_evitar').optional(),
  sobrenomesRegistro: z.array(z.string().regex(/^\p{L}[\p{L}\p{M}]*$/u)).max(10).optional(),
  manterTexto: z.string().max(80).transform(cleanPreference).optional(),
  evitarTexto: z.string().max(80).transform(cleanPreference).optional(),
}).refine(p => !(p.manter?.includes('nada_manter') && p.manterTexto) && !(p.evitar?.includes('nada_evitar') && p.evitarTexto));
