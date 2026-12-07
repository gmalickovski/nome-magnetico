import React, { useEffect, useRef, useState } from 'react';
import { opsFetch } from '../../ops/opsFetch';
import { fieldClass, ghostButtonClass, primaryButtonClass } from './promo-fields';
import { OpsConfirmDialog } from './ui/OpsConfirmDialog';

type Linha = { id: string; categoria: string; chave: string; publico: string; versao: number; publicado: boolean };
type Conteudo = { titulo: string; resumo: string; texto: string; blocos: Record<string, unknown> };
type Ficha = Linha & Conteudo & { updated_at: string; rascunho: Conteudo | null };
type Detalhe = { ficha: Ficha; versoes: { versao: number; publicado_em: string }[] };
type Form = Omit<Conteudo, 'blocos'> & { blocos: string };
const prazoDespublicacao = 'Com o banco disponível para leitura, o painel e os novos PDFs podem levar até 10 minutos para usar o texto de reserva.';
const publics: Record<string, string> = { geral: 'Geral', bebe: 'Bebê', artistico: 'Artístico' };
const categories: Record<string, string> = {
  numero: 'Número', destino: 'Destino', expressao: 'Expressão', motivacao: 'Motivação', impressao: 'Impressão',
  missao: 'Missão', arquetipo: 'Arquétipo', arcano: 'Arcano', bloqueio: 'Bloqueio', licao_carmica: 'Lição cármica',
  tendencia_oculta: 'Tendência oculta', debito_carmico: 'Débito cármico', fases_crescimento: 'Fases do crescimento',
  cores: 'Cores', triangulo: 'Triângulo da Vida',
};

function formDa(f: Ficha): Form {
  const { titulo, resumo, texto, blocos } = f.rascunho ?? f;
  return { titulo, resumo, texto, blocos: JSON.stringify(blocos, null, 2) };
}

export function TextosManager() {
  const [filtro, setFiltro] = useState({ publico: '', categoria: '', chave: '' });
  const [chave, setChave] = useState('');
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState<{ linhas: Linha[]; temMais: boolean } | null>(null);
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [erroLista, setErroLista] = useState('');
  const [status, setStatus] = useState('');
  const [previa, setPrevia] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [despublicar, setDespublicar] = useState(false);
  const [restaurar, setRestaurar] = useState<number | null>(null);
  const tituloEditor = useRef<HTMLHeadingElement>(null);
  const ficha = detalhe?.ficha;
  const alterado = !!(ficha && form && JSON.stringify(form) !== JSON.stringify(formDa(ficha)));

  useEffect(() => {
    const q = new URLSearchParams({ pagina: String(pagina) });
    for (const [k, v] of Object.entries(filtro)) if (v) q.set(k, v);
    let atual = true;
    setLista(null);
    setErroLista('');
    void opsFetch<{ linhas: Linha[]; temMais: boolean }>('/api/ops/textos?' + q).then((res) => {
      if (!atual) return;
      if (res.ok) setLista(res.data);
      else setErroLista(res.error);
    });
    return () => { atual = false; };
  }, [filtro, pagina, refresh]);

  useEffect(() => {
    tituloEditor.current?.focus();
  }, [ficha?.id]);

  async function abrir(id: string) {
    if (alterado || ocupado) return;
    setOcupado(true);
    setErro('');
    setStatus('');
    setPrevia(false);
    setConfirmar(false);
    const res = await opsFetch<Detalhe>('/api/ops/textos/' + id);
    if (res.ok) {
      setDetalhe(res.data);
      setForm(formDa(res.data.ficha));
    } else setErro(res.error);
    setOcupado(false);
  }

  async function executar(acao: 'salvar' | 'publicar' | 'despublicar' | 'restaurar', versao?: number) {
    if (ocupado || !ficha || !form) return;
    let args: Record<string, unknown> = { acao, atualizadoEm: ficha.updated_at };
    setErro('');
    setStatus('');
    if (acao === 'salvar') {
      try {
        const blocos: unknown = JSON.parse(form.blocos);
        if (!blocos || typeof blocos !== 'object' || Array.isArray(blocos)) throw new Error();
        args = { ...args, conteudo: { ...form, blocos } };
      } catch {
        setErro('Os blocos precisam ser um objeto JSON válido.');
        return;
      }
    } else if (acao === 'despublicar') {
      if (alterado || !despublicar || !ficha.publicado) return;
      setDespublicar(false);
    } else if (acao === 'restaurar') {
      if (alterado) return;
      args.versao = versao;
      setRestaurar(null);
    } else if (alterado || !confirmar || !ficha.rascunho) return;

    setOcupado(true);
    setConfirmar(false);
    const rota = '/api/ops/textos/' + ficha.id;
    const res = await opsFetch<{ ficha: Ficha }>(rota, { method: 'PATCH', body: args });
    if (!res.ok) {
      setErro(res.error);
    } else {
      setDetalhe({ ficha: res.data.ficha, versoes: detalhe?.versoes ?? [] });
      setForm(formDa(res.data.ficha));
      const mensagens = { publicar: 'Texto publicado.', despublicar: 'Texto despublicado. ' + prazoDespublicacao,
        salvar: 'Rascunho salvo. O texto publicado não mudou.', restaurar: 'Versão restaurada como rascunho.' };
      setStatus(mensagens[acao]);
      if (acao === 'despublicar') setRefresh((n) => n + 1);
      setPrevia(acao === 'restaurar');
      if (acao === 'publicar') {
        const novo = await opsFetch<Detalhe>(rota);
        if (novo.ok) setDetalhe(novo.data);
        else setErro('O texto foi publicado, mas não foi possível atualizar o histórico. Reabra o texto.');
        setRefresh((n) => n + 1);
      }
    }
    setOcupado(false);
  }

  function editar(k: keyof Form, valor: string) {
    setConfirmar(false);
    setForm((atual) => atual ? { ...atual, [k]: valor } : atual);
  }

  return (
    <div className="space-y-6 text-sm">
      <section className="space-y-3" aria-label="Lista de textos">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end" onSubmit={(event) => {
          event.preventDefault();
          setPagina(1);
          setFiltro({ publico: String(new FormData(event.currentTarget).get('publico') ?? ''),
            categoria: String(new FormData(event.currentTarget).get('categoria') ?? ''), chave: chave.trim() });
        }}>
          <label className="space-y-1">Público<select name="publico" className={fieldClass} defaultValue="">
            <option value="">Todos</option>{Object.entries(publics).map(([k, label]) => <option value={k} key={k}>{label}</option>)}
          </select></label>
          <label className="space-y-1">Categoria<select name="categoria" className={fieldClass} defaultValue="">
            <option value="">Todas</option>{Object.entries(categories).map(([k, label]) => <option value={k} key={k}>{label}</option>)}
          </select></label>
          <label className="space-y-1">Chave exata<input className={fieldClass} value={chave} maxLength={40}
            pattern="[a-z0-9_]*" onChange={(e) => setChave(e.target.value)} placeholder="Ex.: 7" /></label>
          <button type="submit" className={ghostButtonClass}>Filtrar</button>
        </form>
        {erroLista && <p role="alert">{erroLista} <button type="button" className={ghostButtonClass} onClick={() => setRefresh((n) => n + 1)}>Tentar de novo</button></p>}
        {!lista && !erroLista && <p role="status">Carregando textos…</p>}
        {!!lista && !lista.linhas.length && <p>Nenhum texto encontrado.</p>}
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lista?.linhas.map((t) => <li key={t.id}>
            <button type="button" className={ghostButtonClass + ' w-full justify-start flex-wrap text-left disabled:opacity-50'}
              disabled={ocupado || alterado} aria-expanded={ficha?.id === t.id} aria-controls="editor-textos-numerologia"
              onClick={() => void abrir(t.id)}>
              {categories[t.categoria] ?? t.categoria} {t.chave} · {publics[t.publico] ?? t.publico} · {t.publicado ? 'v' + t.versao : 'Não publicado'}
            </button>
          </li>)}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <button className={ghostButtonClass} type="button" disabled={!lista || pagina === 1} onClick={() => setPagina((n) => n - 1)}>Anterior</button>
          <span>Página {pagina}</span>
          <button className={ghostButtonClass} type="button" disabled={!lista?.temMais} onClick={() => setPagina((n) => n + 1)}>Próxima</button>
        </div>
      </section>
      {erro && <p className="text-red-300" role="alert">{erro}</p>}
      {status && <p className="text-green-300" role="status">{status}</p>}
      {ocupado && <p role="status">Aguarde…</p>}
      {ficha && form && <section id="editor-textos-numerologia" className="space-y-4 rounded-xl bg-white/5 p-4" aria-label="Editor do texto">
        <h2 ref={tituloEditor} tabIndex={-1} className="text-lg font-semibold">{categories[ficha.categoria]} {ficha.chave} · {publics[ficha.publico]}</h2>
        <p>{ficha.publicado ? 'Versão publicada: ' + ficha.versao : 'Fora de publicação'}{ficha.rascunho ? ' · Com rascunho' : ''}</p>
        <fieldset disabled={ocupado} className="space-y-3">
          <label className="block space-y-1">Título<input className={fieldClass} value={form.titulo} maxLength={300}
            onChange={(e) => editar('titulo', e.target.value)} /></label>
          <label className="block space-y-1">Resumo<textarea className={fieldClass} value={form.resumo} maxLength={5000} rows={3}
            onChange={(e) => editar('resumo', e.target.value)} /></label>
          <label className="block space-y-1">Texto completo<textarea className={fieldClass} value={form.texto} maxLength={25000} rows={8}
            onChange={(e) => editar('texto', e.target.value)} /></label>
          <details>
            <summary className="cursor-pointer">Blocos avançados</summary>
            <label className="mt-2 block space-y-1">Blocos (JSON)<textarea className={fieldClass + ' font-mono'} value={form.blocos}
              spellCheck={false} rows={6} maxLength={30000} onChange={(e) => editar('blocos', e.target.value)} /></label>
          </details>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryButtonClass} onClick={() => void executar('salvar')}>Salvar rascunho</button>
            <button type="button" className={ghostButtonClass} aria-expanded={previa} onClick={() => setPrevia((v) => !v)}>{previa ? 'Fechar prévia' : 'Ver prévia'}</button>
            {ficha.publicado && <button type="button" className={ghostButtonClass} disabled={alterado}
              onClick={() => setDespublicar(true)}>Despublicar</button>}
            {alterado && <button type="button" className={ghostButtonClass} onClick={() => { setForm(formDa(ficha)); setConfirmar(false); }}>Descartar alterações locais</button>}
            {!alterado && ficha.rascunho && !confirmar && <button type="button" className={ghostButtonClass} onClick={() => { setConfirmar(true); setPrevia(true); }}>Revisar para publicar</button>}
          </div>
          {alterado && <p>Salve ou descarte as alterações antes de abrir outro texto.</p>}
          {previa && <section className="space-y-2 rounded-lg bg-black/20 p-4" aria-label="Prévia editorial">
            <h3 className="font-semibold">Prévia editorial{alterado ? ' (alterações não salvas)' : ''}</h3>
            <p className="break-words font-semibold">{form.titulo}</p>
            <p className="whitespace-pre-wrap break-words">{form.resumo}</p>
            <p className="whitespace-pre-wrap break-words">{form.texto}</p>
            {form.blocos !== '{}' && <details><summary>Ver blocos da prévia</summary><pre className="whitespace-pre-wrap break-words">{form.blocos}</pre></details>}
            <p>Campos de texto vazios usam a reserva do produto, quando disponível.</p>
          </section>}
          {confirmar && <div className="space-y-2" role="group" aria-label="Confirmação de publicação">
            <p>Confirme que o rascunho foi aprovado. Publicar altera o texto usado no painel e nos PDFs deste ambiente.</p>
            <div className="flex flex-wrap gap-2">
              <button className={primaryButtonClass} type="button" onClick={() => void executar('publicar')}>Publicar versão</button>
              <button className={ghostButtonClass} type="button" onClick={() => setConfirmar(false)}>Cancelar</button>
            </div>
          </div>}
        </fieldset>
        <details>
          <summary className="cursor-pointer">Histórico de versões</summary>
          {!detalhe.versoes.length && <p className="mt-2">Sem versões publicadas.</p>}
          <ul className="mt-2 space-y-2">
            {detalhe.versoes.map((v) => <li key={v.versao} className="flex flex-wrap items-center gap-2">
              <span>v{v.versao} · {new Date(v.publicado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</span>
              <button className={ghostButtonClass} type="button" disabled={ocupado || alterado}
                onClick={() => setRestaurar(v.versao)}>Restaurar como rascunho</button>
            </li>)}
          </ul>
        </details>
      </section>}
      <OpsConfirmDialog open={despublicar} title={'Despublicar ' + (ficha?.chave ?? '') + '?'}
        effect={prazoDespublicacao + ' O histórico e o rascunho salvo continuam disponíveis.'}
        confirmLabel="Confirmar despublicação" tone="danger" busy={ocupado}
        onConfirm={() => void executar('despublicar')} onCancel={() => setDespublicar(false)} />
      <OpsConfirmDialog
        open={restaurar !== null}
        title={restaurar === null ? '' : 'Restaurar v' + restaurar + ' como rascunho?'}
        effect={ficha?.rascunho
          ? 'Esta versão substitui o rascunho salvo. O texto publicado não muda.'
          : 'Uma cópia desta versão vira rascunho. O texto publicado não muda.'}
        confirmLabel="Restaurar rascunho"
        busy={ocupado}
        onConfirm={() => { if (restaurar !== null) void executar('restaurar', restaurar); }}
        onCancel={() => setRestaurar(null)}
      />
    </div>
  );
}
