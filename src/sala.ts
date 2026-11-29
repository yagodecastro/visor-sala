/* A sala e as contas que não dependem de tela nem de placa de vídeo: as paredes,
   a ordem delas na fita e a sala sobre a planta.

   As medidas vêm do catálogo (`cenario.sala`). As contas são as de
   `docs/nuvens/cenarios/sala.py` e `cenario.py`: no referencial da sala, com a
   origem no centro do piso, x aponta para a parede A, y para a esquerda (parede
   D) e z para cima. No cenário, o rumo é em graus, anti-horário visto de cima, e
   rumo 0 aponta a parede A para +x. */
import type { NoChao, NomeDaParede, Parada, Planta, Sala } from './tipos'

export type { NomeDaParede }
export type NomeDaTela = NomeDaParede | 'piso'

export const PAREDES: NomeDaParede[] = ['A', 'B', 'C', 'D']

/** Onde a sala está no cenário: o centro do piso, em metros, e para onde a parede A aponta, em graus. */
export interface Pose {
  x: number
  y: number
  rumo: number
  altura: number
}

export function poseDaParada(parada: Parada): Pose {
  return { x: parada.x, y: parada.y, rumo: parada.rumo, altura: parada.altura }
}

/** Largura de cada parede: A e C são as compridas, B e D as curtas. */
export function larguraDaParede(sala: Sala, parede: NomeDaParede): number {
  return parede === 'A' || parede === 'C' ? sala.comprimento : sala.largura
}

/** A que distância do olho a parede fica. */
export function distanciaDaParede(sala: Sala, parede: NomeDaParede): number {
  return parede === 'A' || parede === 'C' ? sala.largura / 2 : sala.comprimento / 2
}

/** A ordem das paredes na fita, e quais delas o desenho do quadro mostra. */
export interface Fita {
  ordem: NomeDaParede[]
  noDesenho: NomeDaParede[]
}

/** A ordem das paredes numa fita: a da sala (`PAREDES`), a partir da que abre a fita, à esquerda. Cada fita traz a sua
    (`primeira_da_fita` das telas da parada); a que não traz segue a `primeira_da_fita_padrao` do catálogo. A página mostra
    as paredes na mesma ordem da fita. */
export function ordemDaFita(primeira: NomeDaParede): NomeDaParede[] {
  const i = PAREDES.indexOf(primeira)
  return [...PAREDES.slice(i), ...PAREDES.slice(0, i)]
}

/* O piso fica colado embaixo da parede A, alinhado com ela (Yago, 12/11/2026). */
export const PAREDE_SOBRE_O_PISO: NomeDaParede = 'A'

/** Onde o piso fica embaixo das paredes na fita: sob a parede A, como a câmera da sala desenha desde 22/11/2026, ou no
    meio da fita, como desenhava antes (as fitas em vídeo renderizadas até essa data). */
export type PisoNaFita = 'sob_a_A' | 'no_meio'
export const PISOS_NA_FITA: readonly PisoNaFita[] = ['sob_a_A', 'no_meio']

/** Onde começa, em fração da largura da fita mostrada na `ordem` dada, a parede que fica sobre o piso. */
export function inicioDaParedeSobreOPiso(sala: Sala, ordem: readonly NomeDaParede[]): number {
  const posicao = ordem.indexOf(PAREDE_SOBRE_O_PISO)
  if (posicao < 0) throw new Error(`A fita ${ordem.join(', ')} não tem a parede ${PAREDE_SOBRE_O_PISO}, que fica sobre o piso.`)
  const total = ordem.reduce((soma, parede) => soma + larguraDaParede(sala, parede), 0)
  return ordem.slice(0, posicao).reduce((soma, parede) => soma + larguraDaParede(sala, parede), 0) / total
}

/** Onde uma tela fica na fita do render, em fração da largura e da altura da fita. */
export interface LugarNaFita {
  x: number
  y: number
  largura: number
  altura: number
}

/** A largura sobre a altura da fita: as quatro paredes lado a lado e, embaixo, o piso, que acrescenta a largura da sala. */
export function proporcaoDaFita(sala: Sala): number {
  return (2 * (sala.comprimento + sala.largura)) / (sala.altura + sala.largura)
}

/** Onde começa, em metros desde a borda esquerda da fita, uma parede, com as paredes na `ordem` da fita. */
function inicioNaFita(sala: Sala, parede: NomeDaParede, ordem: readonly NomeDaParede[]): number {
  return ordem.slice(0, ordem.indexOf(parede)).reduce((soma, antes) => soma + larguraDaParede(sala, antes), 0)
}

/* A fita do render é uma imagem só: as paredes lado a lado na `ordem` dela (`ordemDaFita`) e o piso embaixo, com a
   borda esquerda e a largura da parede que fica sobre ele (`PAREDE_SOBRE_O_PISO`), todas na mesma escala, como a câmera
   da sala do storyboard do Blender desenha. O site mostra cada tela recortando essa imagem. A fita antiga, com `piso`
   `no_meio`, tem o piso no meio da largura. */
export function lugarNaFita(sala: Sala, tela: NomeDaTela, ordem: readonly NomeDaParede[], piso: PisoNaFita = 'sob_a_A'): LugarNaFita {
  const largura = 2 * (sala.comprimento + sala.largura)
  const altura = sala.altura + sala.largura
  if (tela === 'piso') {
    const larguraDoPiso = larguraDaParede(sala, PAREDE_SOBRE_O_PISO)
    return {
      x: (piso === 'no_meio' ? (largura - larguraDoPiso) / 2 : inicioNaFita(sala, PAREDE_SOBRE_O_PISO, ordem)) / largura,
      y: sala.altura / altura,
      largura: larguraDoPiso / largura,
      altura: sala.largura / altura,
    }
  }
  return { x: inicioNaFita(sala, tela, ordem) / largura, y: 0, largura: larguraDaParede(sala, tela) / largura, altura: sala.altura / altura }
}

/** A porta desenhada na fita, nas mesmas linhas da porta da vista de 360° (`segmentosDaPorta`): o contorno, os dois lados
    do encosto e a barra, cada uma como [x1, y1, x2, y2] em fração da fita. A parede da fita é vista de dentro, então a
    direita dela é a de quem a olha de dentro, para onde o deslocamento da porta conta. */
export function portaNaFita(sala: Sala, ordem: readonly NomeDaParede[]): [number, number, number, number][] {
  const { porta } = sala
  const lugar = lugarNaFita(sala, porta.parede, ordem)
  const largura = larguraDaParede(sala, porta.parede)
  const ponto = (aoLado: number, altura: number): [number, number] => [
    lugar.x + ((largura / 2 + porta.deslocamento + aoLado) / largura) * lugar.largura,
    lugar.y + ((sala.altura - altura) / sala.altura) * lugar.altura,
  ]
  const metade = porta.largura / 2
  const encosto = porta.largura_do_encosto / 2
  const barra = porta.comprimento_da_barra / 2
  const linhas: [[number, number], [number, number]][] = [
    [ponto(-metade, 0), ponto(-metade, porta.altura)],
    [ponto(-metade, porta.altura), ponto(metade, porta.altura)],
    [ponto(metade, porta.altura), ponto(metade, 0)],
    [ponto(-encosto, 0), ponto(-encosto, porta.altura)],
    [ponto(encosto, 0), ponto(encosto, porta.altura)],
    [ponto(-barra, porta.altura_da_barra), ponto(barra, porta.altura_da_barra)],
  ]
  return linhas.map(([[x1, y1], [x2, y2]]) => [x1, y1, x2, y2])
}

/* O desenho do storyboard mostra três paredes seguidas: A, B e C. A fita traz as quatro, a partir da `primeira`, e as três
   do desenho vêm destacadas. */
export function fitaDoQuadro(primeira: NomeDaParede): Fita {
  return { ordem: ordemDaFita(primeira), noDesenho: ['A', 'B', 'C'] }
}

export function emRadianos(graus: number): number {
  return (graus * Math.PI) / 180
}

/** Gira um ponto do chão em torno da origem, em graus, no sentido anti-horário visto de cima. */
export function girar([x, y]: NoChao, graus: number): NoChao {
  const cosseno = Math.cos(emRadianos(graus))
  const seno = Math.sin(emRadianos(graus))
  return [x * cosseno - y * seno, x * seno + y * cosseno]
}

/** Metros que o risco da parede A avança além dela, na planta. */
export const RISCO_DA_PAREDE_A = 9

/** A sala no chão do cenário: os quatro cantos e o risco que sai do meio da parede A, a tela principal. */
export interface SalaNoChao {
  cantos: NoChao[]
  paredeA: [NoChao, NoChao]
}

export function salaNoChao(sala: Sala, pose: Pose): SalaNoChao {
  const mx = sala.largura / 2
  const my = sala.comprimento / 2
  const noCenario = (ponto: NoChao): NoChao => {
    const [x, y] = girar(ponto, pose.rumo)
    return [x + pose.x, y + pose.y]
  }
  return {
    cantos: [noCenario([-mx, -my]), noCenario([mx, -my]), noCenario([mx, my]), noCenario([-mx, my])],
    paredeA: [noCenario([mx, 0]), noCenario([mx + RISCO_DA_PAREDE_A, 0])],
  }
}

/** Um retângulo do chão do cenário, de lados paralelos aos eixos: `de` é o canto de menor x e y; `ate`, o de maior. */
export interface TrechoDoChao {
  de: NoChao
  ate: NoChao
}

/** O trecho do chão que um mapa mostra: os mesmos dois cantos da planta. Com zoom, é um pedaço dela.
    O mapa tem o norte em cima: `giro` é quanto o chão do cenário gira para isso, em graus no sentido anti-horário, e
    os dois cantos são medidos no chão já girado. */
export interface Enquadre extends TrechoDoChao {
  giro: number
}

export function enquadreDaPlanta(planta: Planta): Enquadre {
  return { de: [planta.de[0], planta.de[1]], ate: [planta.ate[0], planta.ate[1]], giro: planta.giro }
}

/** Um ponto do chão do cenário sobre o mapa, em porcentagem da largura e da altura dele. No mapa, y cresce para cima. */
export function noMapa(enquadre: Enquadre, ponto: NoChao): NoChao {
  const [x, y] = girar(ponto, enquadre.giro)
  return [
    (100 * (x - enquadre.de[0])) / (enquadre.ate[0] - enquadre.de[0]),
    (100 * (enquadre.ate[1] - y)) / (enquadre.ate[1] - enquadre.de[1]),
  ]
}
