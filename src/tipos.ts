export type NomeDaParede = 'A' | 'B' | 'C' | 'D'

export interface PortaDaSala {
  parede: NomeDaParede
  largura: number
  altura: number
  deslocamento: number
  altura_da_barra: number
  comprimento_da_barra: number
  largura_do_encosto: number
}

export type NoChao = [number, number]

export interface Sala {
  comprimento: number
  largura: number
  altura: number
  olho: number
  porta: PortaDaSala
}

export interface Planta {
  imagem: string
  de: NoChao
  ate: NoChao
  giro: number
}

export interface Parada {
  x: number
  y: number
  rumo: number
  altura: number
}
