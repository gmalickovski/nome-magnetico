// Script clássico do laboratório, compilado em memória.
function iniciarLeitor() {
  const elemento = (id: string) => document.getElementById(id)!;
  const folhas = elemento('folhas');
  const artigos = elemento("capitulo").querySelectorAll("article");
  const total = artigos.length;
  let indice = 0;
  let atual = 'inicio';
  let retorno = atual;
  function ajustar() {
    folhas.style.zoom = String(Math.min(1, (document.documentElement.clientWidth - 24) / 794));
  }
  function abrir(destino: string, numero = indice) {
    if (destino === 'pdf' && atual !== destino) retorno = atual;
    atual = destino;
    indice = numero;
    for (const id of ['inicio','capitulo','pdf']) elemento(id).hidden = destino !== id;
    folhas.hidden = destino !== 'pdf';
    document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.view === destino)));
    for (let i = 0; i < total; i++) (artigos[i] as HTMLElement).hidden = i !== indice;
    (elemento('anterior') as HTMLButtonElement).disabled = indice === 0;
    (elemento('proximo') as HTMLButtonElement).disabled = indice === total - 1;
    ajustar();
    const alvo = destino === 'capitulo' ? artigos[indice] as HTMLElement : elemento(destino);
    alvo.tabIndex = -1;
    alvo.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b =>
    b.onclick = () => abrir(b.dataset.view!));
  document.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(b =>
    b.onclick = () => abrir('capitulo', Number(b.dataset.index)));
  elemento('anterior').onclick = () => abrir('capitulo', indice - 1);
  elemento('proximo').onclick = () => abrir('capitulo', indice + 1);
  elemento('voltar').onclick = () => abrir(retorno);
  elemento('print').onclick = () => window.print();
  window.addEventListener('resize', ajustar);
  abrir('inicio');
}
iniciarLeitor();
