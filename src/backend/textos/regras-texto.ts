/**
 * DEV-362 · Regras de conteúdo dos textos. Textos novos não podem ter nenhum destes pontos.
 * Os textos copiados do código na fase 1 só geram aviso, para a revisão editorial.
 */
import type { TextoNumerologia } from './tipos';

interface Regra {
  motivo: string;
  padrao: RegExp;
}

const REGRAS_GERAIS: Regra[] = [
  { motivo: 'saúde, corpo ou diagnóstico', padrao: /(sa[úu]de|doen[çc]a|diagn[óo]stic|depress[ãa]|reum[áa]tic|arteria(l|is)|enfermidade|impotente|impot[êe]ncia)/i },
  { motivo: 'referência interna ao material ou ao método', padrao: /(\b(do|no|pelo|deste|nosso) curso\b|curso de numerologia|apostila|vibraweb|m[ée]todo padr[ãa]o|\bna aula\b)/i },
  { motivo: 'usar "Tensão Vibracional"', padrao: /incompat[íi]ve(l|is)/i },
  { motivo: 'radiestesia', padrao: /(radiestesi|p[êe]ndulo)/i },
];

const REGRAS_BEBE: Regra[] = [
  { motivo: 'tema adulto ou palavra pesada no texto do bebê', padrao: /(tenta[çc][ãa]|libido|ciclo doloroso|depress[ãa]|\bsexual|\bsexo\b|ci[úu]me|v[íi]cio|trai[çc][ãa]|suic[íi]d|\bmorte\b|vidas? passadas?|encarna[çc])/i },
];

function textosDe(valor: unknown): string[] {
  if (typeof valor === 'string') return [valor];
  if (Array.isArray(valor)) return valor.flatMap(textosDe);
  if (valor && typeof valor === 'object') return Object.values(valor).flatMap(textosDe);
  return [];
}

export interface ProblemaTexto {
  motivo: string;
  trecho: string;
}

export function problemasDoTexto(t: TextoNumerologia): ProblemaTexto[] {
  // Encaminhar a um profissional não é afirmação de saúde.
  const conteudo = textosDe([t.titulo, t.resumo, t.texto, t.blocos])
    .join('\n')
    .replace(/profissional de sa[úu]de/gi, 'profissional');
  const regras = t.publico === 'bebe' ? [...REGRAS_GERAIS, ...REGRAS_BEBE] : REGRAS_GERAIS;
  return regras.flatMap((r) => {
    const achado = conteudo.match(r.padrao);
    return achado ? [{ motivo: r.motivo, trecho: achado[0] }] : [];
  });
}
