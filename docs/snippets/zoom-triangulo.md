# Zoom do Triângulo da Vida

Componente: `src/frontend/components/app/ZoomTriangulo.tsx`. Usado por `TriangleVisualization.tsx`.

Quanto maior o nome, menores os números do triângulo. **O desenho não muda** (nem no painel, nem no PDF); quem lê amplia.

```tsx
<ZoomTriangulo key={`${triangulo.tipo}-${nome}`} titulo={`Triângulo da Vida · ${nome}`}>
  <ChatLifeTriangleSvg nome={nome} linhas={triangulo.linhas} />
</ZoomTriangulo>
```

| Aparelho | Como funciona |
|---|---|
| Celular e tablet | **Sem botão e sem texto.** Em repouso a tela é igual à de antes do zoom existir. Pinça com dois dedos amplia só o triângulo, dentro do quadro, que mantém o tamanho; um dedo move o desenho. Pinça de volta ou toque fora desfaz. |
| Computador (com mouse) | Um único ícone sutil no canto de baixo do desenho (área vazia do triângulo invertido) abre uma janela com o triângulo inteiro. Controles: roda do mouse (aproxima no ponto do cursor, em qualquer parte da janela), arraste depois do zoom, duplo clique, ícones −, +, ajustar e ×, teclado (+, −, 0 e setas) e pinça no touchpad ou na tela de toque. Esc e o fundo escuro fecham. |

Cuidados ao alterar (decisões do dono do produto, 30/11/2026):
- Não acrescentar botão nem instrução no celular; no computador, só ícones sutis.
- Os ouvintes de toque são nativos com `passive: false`; sem isso o aparelho amplia a página inteira junto.
- A janela vai para `document.body` por `createPortal`, senão o painel a corta.
