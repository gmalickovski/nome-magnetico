import { useEffect, useRef, useState } from 'react';
import { abrirMes, obterDataCivilMeuCiclo, type Coorte } from '../../../shared/ciclo-fixture';

type Leitura = {
  dataCivil: string; chaveMes: string; tituloMes: string;
  nomes: { id: string; tipo: string; nome: string; expressao: number }[];
  idInicial: string;
  ciclo: { status: 'calculado'; diaPessoal: number; mesPessoal: number; anoPessoal: number }
    | { status: 'aniversario_bissexto_a_validar' };
  calendario: { status: 'amostra_ficticia'; dias: number[] } | { status: 'catalogo_pendente' };
};

const card = 'min-w-0 space-y-3 rounded-3xl bg-zinc-900 p-5 sm:p-6';
const titulo = 'text-xl font-bold';
const destaque = 'text-4xl font-semibold text-violet-300';

export default function Painel({ leituras, modo }: { leituras: Leitura[]; modo: string | null }) {
  const [data, setData] = useState(modo === 'relogio' ? '' : leituras[modo === 'antes' ? 0 : 1].dataCivil);
  const [id, escolher] = useState(leituras[0].idInicial);
  const [historico, guardar] = useState<string[]>([]);
  useEffect(() => {
    if (modo !== 'relogio') return;
    function atualizar() {
      if (document.visibilityState === 'visible') setData(obterDataCivilMeuCiclo(new Date()).dataCivil);
    }
    atualizar();
    document.addEventListener('visibilitychange', atualizar);
    window.addEventListener('pageshow', atualizar);
    return () => {
      document.removeEventListener('visibilitychange', atualizar);
      window.removeEventListener('pageshow', atualizar);
    };
  }, [modo]);
  const p = leituras.find(l => l.dataCivil === data);
  if (!p) return <p>{data ? 'Data fora da amostra.' : 'Conferindo a data…'}</p>;
  const nome = p.nomes.find(n => n.id === id)!;
  const ciclo = p.ciclo.status === 'calculado' ? p.ciclo : null;
  const dia = Number(data.slice(-2));
  const dias = p.calendario.status === 'amostra_ficticia' ? p.calendario.dias : [];
  const proxima = dias.find(d => d > dia);
  const inicio = new Date(p.chaveMes + '-01T00:00:00Z');
  const total = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0)).getUTCDate();

  return <>
    <header className="mb-5 grid gap-4 md:grid-cols-2 md:items-center">
      <div aria-live="polite" data-hub={data}>
        <p className="text-sm text-zinc-400">Minha área · Resumo simulado</p>
        <p className="text-lg">{nome.nome} · {dia} de {p.tituloMes}</p>
      </div>
      <label className="text-sm">Nome acompanhado
        <select id="nome-acompanhado" className="mt-2 min-h-12 w-full rounded-xl bg-zinc-800 px-3"
          value={id} onChange={e => {
            const novo = e.target.value;
            escolher(novo);
            guardar(h => [data.split('-').reverse().join('/') + ' · ' + p.nomes.find(n => n.id === novo)!.nome, ...h]);
          }}>
          {p.nomes.map(n => <option key={n.id} value={n.id}>{n.tipo} · {n.nome}</option>)}
        </select>
      </label>
    </header>
    <div className="grid gap-4 md:grid-cols-2" data-mes={p.chaveMes}>
      <section className={card + ' bg-gradient-to-br from-[#2A1B4A] to-zinc-900'} data-hoje={data}>
        <h2 className={titulo}>Hoje · {dia} de {p.tituloMes}</h2>
        {ciclo ? <p className="flex items-center gap-5 py-3 text-lg">Dia pessoal <strong className="grid h-24 w-24 place-items-center rounded-full bg-violet-500/15 text-5xl text-violet-200 ring-2 ring-inset ring-violet-400">{ciclo.diaPessoal}</strong></p>
          : <p>A transição de 29 de fevereiro aguarda revisão.</p>}
        <p>{proxima ? 'Próxima data marcada na amostra · ' + proxima : 'Sem próximas datas na amostra deste mês.'}</p>
      </section>
      <section className={card}>
        <h2 className={titulo}>Este mês</h2>
        {ciclo && <p>Mês pessoal <strong className={destaque}>{ciclo.mesPessoal}</strong></p>}
        <div className="h-2 overflow-hidden rounded-full bg-zinc-700" role="progressbar"
          aria-label="Progresso do mês" aria-valuenow={dia} aria-valuemin={0} aria-valuemax={total}>
          <div className="h-full rounded-full bg-violet-400" style={{ width: (100 * dia / total) + '%' }} />
        </div>
        {ciclo ? <Abertura key={data} mes={p.chaveMes} numero={ciclo.mesPessoal} /> : <p>Leitura indisponível.</p>}
      </section>
      <section className={card + ' md:row-span-2'}>
        <h2 className={titulo}>Calendário</h2>
        <p className="capitalize">{p.tituloMes}</p>
        <Calendario key={data} dias={dias} hoje={dia} total={total} offset={inicio.getUTCDay()} />
      </section>
      <section className={card}>
        <h2 className={titulo}>Seu ano pessoal</h2>
        {ciclo && <p className={destaque}>{ciclo.anoPessoal}</p>}
        <p>Tema e marcos do ano aguardam validação.</p>
      </section>
      <section className={card}>
        <h2 className={titulo}>Seu nome neste Ciclo</h2>
        <p aria-live="polite">{nome.nome} · Expressão simulada <strong id="expressao" className="text-amber-300">{nome.expressao}</strong></p>
        <p>A troca de nome não muda os períodos nem as datas do calendário. A relação com o mês ainda está em revisão.</p>
      </section>
      <section className={card}>
        <h2 className={titulo}>Histórico e reflexão</h2>
        <p>Qual momento deste mês você gostaria de lembrar?</p>
        <details><summary className="cursor-pointer py-3">Nomes escolhidos nesta visita ({historico.length})</summary>
          <ul>{historico.map((h, i) => <li key={i}>{h}</li>)}</ul>
        </details>
        <p className="text-sm text-zinc-400">Leituras anteriores indisponíveis na amostra.</p>
      </section>
      <section className={card}>
        <h2 className={titulo}>Conta e assinatura</h2>
        <p>Acesso ativo simulado. Sem cobrança, renovação ou assinatura real.</p>
      </section>
    </div>
  </>;
}

function Calendario({ dias, hoje, total, offset }: { dias: number[]; hoje: number; total: number; offset: number }) {
  const [dia, selecionar] = useState(hoje);
  return <>
    <div className="grid grid-cols-7 text-center" data-calendario>
      {['D','S','T','Q','Q','S','S'].map((s, i) => <span key={i} className="py-2 text-sm text-zinc-400">{s}</span>)}
      {Array.from({ length: total }, (_, i) => i + 1).map(d =>
        <button key={d} type="button" className="relative min-h-11 rounded-xl hover:bg-zinc-700 aria-pressed:bg-violet-700 aria-[current=date]:text-amber-300"
          style={d === 1 ? { gridColumnStart: offset + 1 } : undefined}
          aria-label={'Dia ' + d + (dias.includes(d) ? ', marcado' : '')}
          aria-current={d === hoje ? 'date' : undefined} aria-pressed={dia === d} onClick={() => selecionar(d)}>
          {d}{dias.includes(d) && <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-violet-300" />}
        </button>)}
    </div>
    <p className="text-sm text-zinc-400">{dias.length ? 'Ponto violeta · Dia favorável fictício, sem recomendação.' : 'Sem catálogo validado para esta data de nascimento.'}</p>
    <p aria-live="polite">Dia {dia} · {dias.includes(dia) ? 'Marcado pela amostra natal. Motivo em revisão.' : 'Sem indicação na amostra.'}</p>
  </>;
}

// Uma pessoa fictícia por sessão da aba. Nunca enviar dados ou instrumentar a conta.
function Abertura({ mes, numero }: { mes: string; numero: number }) {
  const [consentido, consentir] = useState(false);
  const [aberta, abrir] = useState(false);
  const [registro, mostrar] = useState<Coorte>({});
  const trecho = useRef<HTMLParagraphElement>(null);
  const chave = 'dev-468:fixture:v1';
  useEffect(() => {
    if (!aberta || !consentido || !trecho.current) return;
    const observador = new IntersectionObserver(([entrada]) => {
      if (document.visibilityState !== 'visible' || entrada.intersectionRatio < 1) return;
      const anterior: Coorte = JSON.parse(sessionStorage.getItem(chave) ?? '{}');
      const atual = abrirMes(anterior, mes, { autorizado: true, consentido, visivel: true, abertura: aberta });
      if (atual !== anterior) sessionStorage.setItem(chave, JSON.stringify(atual));
      mostrar(atual);
      observador.disconnect();
    }, { threshold: 1 });
    observador.observe(trecho.current);
    function ocultar() {
      if (document.hidden) {
        observador.disconnect();
        abrir(false);
      }
    }
    document.addEventListener('visibilitychange', ocultar);
    return () => {
      observador.disconnect();
      document.removeEventListener('visibilitychange', ocultar);
    };
  }, [mes, aberta, consentido]);
  return <>
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" className="h-5 w-5 accent-violet-600" checked={consentido}
        onChange={e => { consentir(e.target.checked); abrir(false); }} />
      Simular consentimento para contagem local
    </label>
    <button type="button" className="min-h-11 rounded-full bg-violet-700 px-5 font-semibold hover:bg-violet-600"
      aria-expanded={aberta} onClick={() => abrir(!aberta)}>{aberta ? 'Fechar leitura' : 'Abrir leitura do mês'}</button>
    {aberta && <p ref={trecho}>Exemplo de leitura · Mês pessoal {numero}. Tema e prioridades aguardam validação.</p>}
    {consentido && registro.primeira && <p className="text-sm" data-retorno={registro.segunda ?? ''}>
      Primeira leitura {registro.primeira} · Retornos simulados {Number(!!registro.segunda)}
    </p>}
  </>;
}
