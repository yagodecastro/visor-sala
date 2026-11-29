/* As contas das surpresas do Luiz na vista Sala (src/componentes/SalaEm3D.vue): o clarão numa parede do filme, o canto
   da sala mais longe de quem vê, se quem vê está à vista dele e a altura de um pulo. Os valores vêm da seção
   `boneco.surpresas` de conteudo/sala-em-3d.json. O referencial é o de `sala.ts`: x para a parede A, y para a D. */
import type { Sala } from './tipos'
import { PAREDES, type NomeDaParede, type NomeDaTela } from './sala'
import type { Luz, PuloDoBoneco, Surpresas } from './salaEm3D'

/** A média recente do brilho de cada parede; null antes da primeira leitura. */
export interface MemoriaDoBrilho { media: Record<NomeDaParede, number> | null }

function brilho([r, g, b]: Luz): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Compara o brilho de cada parede com a média recente dela e devolve a parede do maior clarão (o brilho acima de
    `limiar` vezes a média e mais que `minimo` acima dela), ou null. Depois, leva a média em direção à leitura, na
    proporção do tempo entre leituras sobre `media_de_segundos`. */
export function procurarClarao(memoria: MemoriaDoBrilho, luzes: Record<NomeDaTela, Luz>, filme: Surpresas['filme']): NomeDaParede | null {
  const agora = Object.fromEntries(PAREDES.map((nome) => [nome, brilho(luzes[nome])])) as Record<NomeDaParede, number>
  const media = memoria.media
  if (media === null) {
    memoria.media = agora
    return null
  }
  let clarao: NomeDaParede | null = null
  let maiorSalto = 0
  for (const nome of PAREDES) {
    const salto = agora[nome] - media[nome]
    if (agora[nome] > media[nome] * filme.limiar && salto > filme.minimo && salto > maiorSalto) {
      clarao = nome
      maiorSalto = salto
    }
  }
  const passo = Math.min(1, filme.segundos_entre_leituras / filme.media_de_segundos)
  for (const nome of PAREDES) media[nome] += (agora[nome] - media[nome]) * passo
  return clarao
}

/** O meio de uma parede no chão, em metros. */
export function meioDaParede(sala: Sala, nome: NomeDaParede): [number, number] {
  const [mx, my] = [sala.largura / 2, sala.comprimento / 2]
  const meios: Record<NomeDaParede, [number, number]> = { A: [mx, 0], B: [0, -my], C: [-mx, 0], D: [0, my] }
  return meios[nome]
}

/** O canto da área em que o Luiz anda (a sala menos a `margem`) mais longe do ponto dado. */
export function cantoMaisLonge(sala: Sala, margem: number, [x, y]: [number, number]): [number, number] {
  const [mx, my] = [Math.max(0, sala.largura / 2 - margem), Math.max(0, sala.comprimento / 2 - margem)]
  return [x > 0 ? -mx : mx, y > 0 ? -my : my]
}

/** O ângulo, de -π a π, entre um rumo e a direção de um ponto a outro. */
export function anguloAte(rumo: number, de: [number, number], ate: [number, number]): number {
  const direcao = Math.atan2(ate[1] - de[1], ate[0] - de[0])
  return Math.atan2(Math.sin(direcao - rumo), Math.cos(direcao - rumo))
}

/** A altura de um pulo, em metros, `segundos` depois de ele começar: sobe e desce numa parábola, do chão ao chão. */
export function alturaDoPulo(pulo: PuloDoBoneco, segundos: number): number {
  const u = segundos / pulo.segundos
  if (u <= 0 || u >= 1) return 0
  return 4 * pulo.altura * u * (1 - u)
}
