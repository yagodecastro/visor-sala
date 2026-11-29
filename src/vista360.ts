/* As contas da vista de 360° de cada parada: onde ficam, na imagem que dá a volta inteira em torno do olho, as doze
   arestas da sala e o alto de cada parede.

   A imagem vem do render (nuvens-blender/render.py, desenhar_a_vista_360): equirretangular, com o meio na parede A
   e a direita do meio para o lado da parede B. Aqui, o giro (`yaw`) é zero na direção da parede A e cresce para a
   direita, e a inclinação (`pitch`) é zero no horizonte do olho e cresce para cima, os dois em radianos, como o
   Photo Sphere Viewer conta. O referencial da sala é o de `sala.ts`: x para a parede A, y para a D, z para cima, a
   origem no centro do piso e o olho em (0, 0, olho). */
import type { NomeDaParede, Sala } from './tipos'

/** Uma direção a partir do olho, em radianos. */
export interface Direcao {
  yaw: number
  pitch: number
}

export type Ponto = [number, number, number]

/* Convenção do referencial da sala (origem no meio do piso, z para cima):
   - Parede A: x = +largura/2, meio da base em (+largura/2, 0, 0); quem a olha de dentro tem a parede B à direita (-y).
   - Parede B: y = -comprimento/2, meio da base em (0, -comprimento/2, 0); quem a olha de dentro tem a parede C à direita (-x).
   - Parede C: x = -largura/2, meio da base em (-largura/2, 0, 0); quem a olha de dentro tem a parede D à direita (+y).
   - Parede D: y = +comprimento/2, meio da base em (0, +comprimento/2, 0); quem a olha de dentro tem a parede A à direita (+x).
   O deslocamento da porta conta do meio da parede na base, positivo para a direita de quem a olha de dentro. */
interface GeometriaDaParede {
  meioDaBase: (sala: Sala) => Ponto
  vetorDireita: [number, number, number]
}

const GEOMETRIA_DAS_PAREDES: Record<NomeDaParede, GeometriaDaParede> = {
  A: { meioDaBase: (sala) => [sala.largura / 2, 0, 0], vetorDireita: [0, -1, 0] },
  B: { meioDaBase: (sala) => [0, -sala.comprimento / 2, 0], vetorDireita: [-1, 0, 0] },
  C: { meioDaBase: (sala) => [-sala.largura / 2, 0, 0], vetorDireita: [0, 1, 0] },
  D: { meioDaBase: (sala) => [0, sala.comprimento / 2, 0], vetorDireita: [1, 0, 0] },
}

/** Os segmentos 3D da porta na sala: o contorno (lado esquerdo, alto e lado direito; o pé fica no chão, sem linha) e,
    dentro dele, os dois lados do encosto entre as folhas e a barra de abrir. */
export function segmentosDaPorta(sala: Sala): [Ponto, Ponto][] {
  const { porta } = sala
  const geo = GEOMETRIA_DAS_PAREDES[porta.parede]
  if (geo === undefined) throw new Error(`A porta cita a parede ${porta.parede}, que a sala não tem.`)
  const [cx, cy] = geo.meioDaBase(sala)
  const [dx, dy] = geo.vetorDireita
  const meioX = cx + porta.deslocamento * dx
  const meioY = cy + porta.deslocamento * dy
  const metade = porta.largura / 2

  const peEsquerdo: Ponto = [meioX - metade * dx, meioY - metade * dy, 0]
  const peDireito: Ponto = [meioX + metade * dx, meioY + metade * dy, 0]
  const altoEsquerdo: Ponto = [peEsquerdo[0], peEsquerdo[1], porta.altura]
  const altoDireito: Ponto = [peDireito[0], peDireito[1], porta.altura]
  /** Um ponto da porta a `aoLado` metros do meio dela (positivo para a direita) e `altura` metros do chão. */
  const naPorta = (aoLado: number, altura: number): Ponto => [meioX + aoLado * dx, meioY + aoLado * dy, altura]
  const encosto = porta.largura_do_encosto / 2
  const barra = porta.comprimento_da_barra / 2

  return [
    [peEsquerdo, altoEsquerdo],
    [altoEsquerdo, altoDireito],
    [altoDireito, peDireito],
    [naPorta(-encosto, 0), naPorta(-encosto, porta.altura)],
    [naPorta(encosto, 0), naPorta(encosto, porta.altura)],
    [naPorta(-barra, porta.altura_da_barra), naPorta(barra, porta.altura_da_barra)],
  ]
}

/** Os segmentos da porta (os de `segmentosDaPorta`), cada um amostrado em `pedacos` trechos. */
export function contornoDaPorta(sala: Sala, pedacos: number): Direcao[][] {
  return segmentosDaPorta(sala).map(([a, b]) =>
    Array.from({ length: pedacos + 1 }, (_, i) => {
      const t = i / pedacos
      return direcaoDoPonto(sala, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }),
  )
}

/** A direção, a partir do olho, de um ponto no referencial da sala. */
export function direcaoDoPonto(sala: Sala, [x, y, z]: Ponto): Direcao {
  return { yaw: Math.atan2(-y, x), pitch: Math.atan2(z - sala.olho, Math.hypot(x, y)) }
}

/** Os oito cantos da sala: os do piso e, na mesma ordem, os do teto. */
function cantos(sala: Sala): Ponto[] {
  const [mx, my] = [sala.largura / 2, sala.comprimento / 2]
  const doPiso: [number, number][] = [[mx, -my], [mx, my], [-mx, my], [-mx, -my]]
  return [...doPiso.map(([x, y]): Ponto => [x, y, 0]), ...doPiso.map(([x, y]): Ponto => [x, y, sala.altura])]
}

/** As doze arestas da sala, cada uma pelos dois cantos. */
const ARESTAS: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]

/** As doze arestas da sala, cada uma pelos dois cantos, em metros. */
export function segmentosDasArestas(sala: Sala): [Ponto, Ponto][] {
  const todos = cantos(sala)
  return ARESTAS.map(([de, ate]) => {
    const [a, b] = [todos[de], todos[ate]]
    if (a === undefined || b === undefined) throw new Error(`A aresta ${de}-${ate} cita um canto que a sala não tem.`)
    return [a, b]
  })
}

/** As doze arestas, cada uma como uma linha de `pedacos` trechos: reta na sala, ela vira curva na imagem. */
export function arestasDaSala(sala: Sala, pedacos: number): Direcao[][] {
  const todos = cantos(sala)
  return ARESTAS.map(([de, ate]) => {
    const [a, b] = [todos[de], todos[ate]]
    if (a === undefined || b === undefined) throw new Error(`A aresta ${de}-${ate} cita um canto que a sala não tem.`)
    return Array.from({ length: pedacos + 1 }, (_, i) => {
      const t = i / pedacos
      return direcaoDoPonto(sala, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    })
  })
}

/** O meio da aresta de cima de cada parede: a letra dela fica logo acima, no teto escuro. */
export function topoDasParedes(sala: Sala): Record<NomeDaParede, Direcao> {
  const [mx, my, alto] = [sala.largura / 2, sala.comprimento / 2, sala.altura]
  return {
    A: direcaoDoPonto(sala, [mx, 0, alto]),
    B: direcaoDoPonto(sala, [0, -my, alto]),
    C: direcaoDoPonto(sala, [-mx, 0, alto]),
    D: direcaoDoPonto(sala, [0, my, alto]),
  }
}

/** Uma direção na imagem chapada, em fração da largura e da altura (0 a 1, a partir do canto de cima à esquerda). */
export function naImagem({ yaw, pitch }: Direcao): [number, number] {
  return [0.5 + yaw / (2 * Math.PI), 0.5 - pitch / Math.PI]
}

/** A linha na imagem chapada, partida onde ela cruza a emenda (o fundo da parede C), para não riscar a imagem de lado a lado. */
export function trechosNaImagem(linha: Direcao[]): [number, number][][] {
  const trechos: [number, number][][] = []
  let atual: [number, number][] = []
  let anterior: Direcao | undefined
  for (const direcao of linha) {
    if (anterior !== undefined && Math.abs(direcao.yaw - anterior.yaw) > Math.PI) {
      trechos.push(atual)
      atual = []
    }
    atual.push(naImagem(direcao))
    anterior = direcao
  }
  trechos.push(atual)
  return trechos.filter((trecho) => trecho.length > 1)
}

/** A borda do teto na imagem chapada, de ponta a ponta, em `pedacos` trechos: acima dela, o olho vê o teto da sala,
    que não é tela. Em cada giro, a borda é a aresta de cima da parede que o olho encontra nessa direção. */
export function bordaDoTeto(sala: Sala, pedacos: number): [number, number][] {
  const [mx, my] = [sala.largura / 2, sala.comprimento / 2]
  return Array.from({ length: pedacos + 1 }, (_, i) => {
    const yaw = (i / pedacos - 0.5) * 2 * Math.PI
    const [cx, cy] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))]
    const distancia = Math.min(cx > 0 ? mx / cx : Infinity, cy > 0 ? my / cy : Infinity)
    return naImagem({ yaw, pitch: Math.atan2(sala.altura - sala.olho, distancia) })
  })
}

/** Em quantos trechos a borda do teto é riscada, de ponta a ponta da imagem. */
export const PEDACOS_DO_TETO = 512
/** Quanto da altura da imagem fica acima do recorte da chapada na tela, para as letras não serem cortadas. */
const FOLGA_DAS_LETRAS = 0.04

/** A fração do alto da imagem que a chapada perde na tela: o recorte começa logo acima do ponto mais alto das paredes, com
    folga para as letras. */
export function corteDaChapada(sala: Sala): number {
  return Math.max(0, Math.min(...bordaDoTeto(sala, PEDACOS_DO_TETO).map(([, y]) => y)) - FOLGA_DAS_LETRAS)
}

/** A largura sobre a altura da chapada na tela, já sem o teto. */
export function proporcaoDaChapada(sala: Sala): number {
  return 2 / (1 - corteDaChapada(sala))
}

/** O contorno do teto na imagem chapada: a borda dele e os dois cantos de cima da imagem. */
export function contornoDoTeto(sala: Sala, pedacos: number): [number, number][] {
  return [...bordaDoTeto(sala, pedacos), [1, 0], [0, 0]]
}
