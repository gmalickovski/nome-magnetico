// Fixture-only adapter for #386. No cookies, external calls or persisted state.
import { resolveEntry, type Entry, type Grant, type Source } from '../../src/backend/account/access';
import { APP_CLIENT_NAV_LABELS } from '../../src/frontend/components/app/app-client-nav-shared';

const day = 86_400_000;
const now = 40 * day;
const active = { startsAt: now - day, status: 'active' } as const;
const ciclo: Grant = { ...active, product: 'ciclo', paidUntil: now + day };
const harmonizacao: Grant = { ...active, product: 'harmonizacao' };
const mapa: Grant = { ...active, product: 'mapa', edition: 'demo' };
const scenarios = {
  nenhum: [], ciclo: [ciclo], harmonizacao: [harmonizacao], mapa: [mapa],
  'ciclo-harmonizacao': [harmonizacao, ciclo], 'ciclo-mapa': [mapa, ciclo],
  'harmonizacao-mapa': [mapa, harmonizacao], todos: [mapa, harmonizacao, ciclo],
  expirado: [{ ...harmonizacao, startsAt: 0 }],
  cancelado: [{ ...ciclo, status: 'cancelled' }, mapa],
  pro: [{ ...active, product: 'pro', paidUntil: now + day }],
} satisfies Record<string, Grant[]>;

type Scenario = keyof typeof scenarios;
const paid = ['ciclo', 'harmonizacao', 'mapa'] as const;
export const products = [...paid, 'essencia'] as const;
export type Product = typeof products[number];
const documents = {
  capitulo: { product: 'mapa', edition: 'demo', view: 'chapter' },
  historico: { product: 'harmonizacao', id: 'demo', view: 'history' },
} as const;
const pages = ['login', 'conta', ...Object.keys(APP_CLIENT_NAV_LABELS), ...products, ...Object.keys(documents)];

export async function preview(params: URLSearchParams) {
  const key = params.get('caso') ?? 'nenhum';
  const page = params.get('tela') ?? 'inicio';
  if (!Object.hasOwn(scenarios, key) || !pages.includes(page)) return null;
  const scenario = key as Scenario;
  const scope = { sessionUserId: 'demo', ownerId: params.get('titular') ?? 'demo' };
  const read: Source = async ownerId => ({
    ownerId, grants: scenarios[scenario],
    legacy: scenario === 'expirado' ? [{ id: 'demo', history: true, pdf: false }] : [],
  });
  const resolve = (entry: Entry) => resolveEntry(scope, read, entry, now, { enabled: true });
  const product = products.find(id => id === page);
  const doc = page === 'capitulo' || page === 'historico' ? documents[page] : undefined;
  const target = product ?? doc;
  const result = await resolve(target ? { kind: 'link', target } : { kind: page === 'login' ? 'login' : 'hub' });
  if (!('personal' in result) || result.destination === 'denied') return null;

  const { personal, featureEssencia } = result;
  const screen = page === 'login' ? (result.destination === 'hub' ? 'inicio' : personal[0]) : page;
  const available = products.find(id => id === screen);
  const cards: Product[] = [...personal, 'essencia', ...paid.filter(id => !personal.includes(id))];
  const href = (id: string) => '/previa-area?caso=' + scenario + '&tela=' + id;
  const nav = Object.entries(APP_CLIENT_NAV_LABELS).map(([id, label]) => ({
    id, label, href: href(id), active: id === screen || (id === 'analises' && !!doc),
  }));
  const library = [];
  for (const [id, resource] of Object.entries(documents)) {
    const access = await resolve({ kind: 'link', target: resource });
    if (typeof access.destination === 'object') library.push(id);
  }
  return { screen, scenario, personal, cards, featureEssencia, href, nav, library,
    product: available, discovery: result.destination === 'discovery' };
}
