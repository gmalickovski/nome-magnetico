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
| Celular e tablet | Toque no desenho, em **Ampliar** ou use dois dedos. Amplia dentro do próprio quadro, que mantém o tamanho. Tocar fora ou em **Fechar** volta ao normal. |
| Computador (mouse e tela a partir de 1024 px) | O desenho do painel não muda. **Ampliar triângulo** abre uma janela com o triângulo inteiro, − e + (arraste para mover) e **Fechar** (Esc e o fundo escuro também fecham). |

Cuidados ao alterar:
- Os ouvintes de toque são nativos com `passive: false`; sem isso o aparelho amplia a página inteira junto.
- A linha de controles do celular existe nos dois estados, para nada em volta se mexer.
- A janela vai para `document.body` por `createPortal`, senão o painel a corta.
