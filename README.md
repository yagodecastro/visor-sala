# visor-sala

Visualizador 3D da sala imersiva do ITA Ceará (Vue 3 + Three.js + `hls.js`), compartilhado entre os sites [`nuvens-ita`](https://github.com/yagodecastro/nuvens-ita) e [`deck-ita`](https://github.com/yagodecastro/deck-ita) via submódulo Git.

## O que contém

- `src/componentes/SalaEm3D.vue`: visualizador da sala em 3D (andar, olhar, zoom, giroscópio, óculos no celular, RV, controle de videogame, luzes do teto, Luiz, projeção das 5 telas e **Modo leve**).
- `src/sala.ts`, `src/salaEm3D.ts`, `src/vista360.ts`, `src/oculosNoCelular.ts`: geometria da sala, câmeras, fita e medidas.
- `src/boneco.ts`, `src/surpresasDoLuiz.ts`: boneco de escala e animações.
- `src/composables/useFonteDoVideo.ts`: reprodução MP4 / HLS.
- `src/composables/useVideoControls.ts` e `src/componentes/VideoControls.vue`: barra de controle do vídeo (tocar, ±10 s, som, volume e tempo), para um vídeo ou para vários que tocam juntos.
- `conteudo/sala-em-3d.json`: parâmetros padrão da sala em 3D.

## Props principais de `SalaEm3D`

- `prefixoDoNavegador`: prefixo das chaves no `localStorage` (`nuvens-ita`, `sala-imersiva`, etc.).
- `luizDePartida`: define se o Luiz começa ligado quando não há escolha salva.
- `modoLeveDePartida`: define se o Modo leve começa ligado quando não há escolha salva.
- `equirretangular`: projeta vídeo 360° equirretangular quando não há fita recortada.
- `rumoInicial`: direção inicial ao voltar ao centro.
- `autoplay` e `loop`: tocam o vídeo de `fita` ao abrir e o repetem; sem `loop`, o evento `ended` avisa o fim.
- `fluxo` e `streamSources`: a fita montada ao vivo pela página e os vídeos de origem dela, que os controles comandam.

## Modo leve

Botão **Modo leve** no menu da vista (atalho `L`), salvo no `localStorage` em `<prefixo>:modo-leve`:

- fixa `setPixelRatio(1)`;
- desliga os passes de pós-processamento (feixes, ofuscamento, brilho e lente) e renderiza direto sem buffer `HalfFloatType`;
- reduz `anisotropy` da textura para `1`;
- pula o desfoque e a franja cromática no shader das telas;
- pula a medição de ofuscamento no loop de render.

## Comandos

```sh
bun run typecheck   # vue-tsc --noEmit
bun test            # vitest run
```
