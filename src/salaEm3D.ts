/* As contas da vista Sala: a sala em 3D, com as quatro paredes e o piso recortados da fita do render, para andar dentro
   dela como o público anda. O referencial é o de `sala.ts`: x para a parede A, y para a D, z para cima, a origem no
   centro do piso. Como andar (abertura, velocidade, distância mínima da parede) e como a luz da projeção aparece na sala
   (o preto projetado, o reflexo no teto, o brilho) vêm de `conteudo/sala-em-3d.json`, que diz o que é cada valor. */
import bruto from '../conteudo/sala-em-3d.json'
import type { Sala } from './tipos'
import { PAREDES, larguraDaParede, lugarNaFita, type NomeDaParede, type NomeDaTela, type PisoNaFita } from './sala'
import type { Ponto } from './vista360'

export interface ComoAndar {
  /** A abertura vertical da vista ao abrir, em graus. */
  campo: number
  /** A menor e a maior abertura do zoom, em graus. */
  campo_minimo: number
  campo_maximo: number
  /** Quantos graus cada toque nos botões de zoom muda a abertura. */
  passo_do_campo: number
  /** Graus da abertura por unidade de rolagem da pinça no trackpad. */
  campo_por_pinca: number
  /** Metros por segundo. */
  velocidade: number
  /** Os segundos que o passo leva para chegar à velocidade e para parar. */
  inercia: number
  /** Quantas vezes mais rápido com o Shift. */
  rapido: number
  /** A menor distância, em metros, entre o olho e uma parede. */
  margem: number
  /** Radianos que a vista gira por pixel arrastado. */
  sensibilidade: number
  /** Graus por segundo que a vista gira com Q e E apertados. */
  giro: number
  /** A altura do pulo, em metros acima do olho. */
  pulo: number
  /** A queda depois do pulo, em metros por segundo ao quadrado. */
  gravidade: number
  /** O agachar com o C: quantos metros o olho desce e em quantos segundos. */
  agachar: { descida: number; segundos: number }
  /** O sobe e desce da cabeça ao andar: a altura, em metros, e quantos metros se anda por passo. */
  balanco: { altura: number; comprimento_do_passo: number }
  /** Se as arestas e a porta em branco começam ligadas na vista Sala. */
  linhas_de_partida: boolean
  /** A alavanca da tela de toque: a fração da largura da vista, à esquerda, em que o dedo anda, e quantos pixels de
      arrasto dão a velocidade cheia. */
  alavanca_de_toque: { parte_da_tela: number; pixels_ate_a_velocidade_cheia: number }
}

/** Uma peça na sala: o lugar do alto dela, em metros, e o rumo da frente, em graus a partir da parede A. */
export interface LugarDaPeca { x: number; y: number; z: number; rumo: number }
/** Um projetor: além do lugar, a `inclinacao` da frente, em graus (0 na horizontal, −90 para baixo), e a tela que ele acende. */
export interface Projetor extends LugarDaPeca { inclinacao: number; tela: NomeDaTela }
/** As caixas de som da sala: as três da frente (na parede A), as duas de surround (na C) e o subwoofer. */
export const CAIXAS_DE_SOM = ['L', 'C', 'R', 'SL', 'SR', 'subwoofer'] as const
export type NomeDaCaixa = (typeof CAIXAS_DE_SOM)[number]
/** Uma caixa de som: o nome, o lugar e se a peça aparece na sala (a escondida no forro não aparece). */
export interface CaixaDeSom extends LugarDaPeca { nome: NomeDaCaixa; visivel: boolean }
export interface FormaDaPeca { tamanho: [number, number, number]; cor: Luz }

/** O que se vê na sala além das telas (o que cada valor quer dizer está no LEIA do JSON). */
export interface Equipamentos {
  refletancia: number
  luz_nas_pessoas: { das_paredes: number; do_piso: number; do_teto: number }
  imagem_nas_pessoas: { forca: number; queda: number; aumento_maximo: number; borda: number }
  barra_da_porta: { espessura: number; afastamento: number; cor: Luz }
  /** O vão no forro em que fica o projetor que passa do forro: o tamanho em x e em y e quanto ele sobe acima do forro, em metros. */
  vao_no_forro: { largura: number; comprimento: number; profundidade: number }
  moldura_da_porta: { largura: number; relevo: number; relevo_do_encosto: number; luz_na_frente: number; luz_nos_lados: number }
  projetor: FormaDaPeca
  caixa: FormaDaPeca
  projetores: Projetor[]
  caixas: CaixaDeSom[]
  boneco: Boneco
  /** O corpo de quem está na vista, visto ao olhar para baixo: as cores da roupa e quantos metros ele fica atrás do olho. */
  corpo_de_quem_ve: { cores: Record<ParteDaRoupa, Luz>; atras_do_olho: number; olho_acima_do_pescoco: number }
}

/** Os gestos que a pessoa da tecla B às vezes faz numa pausa: coçar a cabeça, olhar o relógio e espreguiçar. */
export const GESTOS_DA_PAUSA = ['cocar', 'relogio', 'espreguicar'] as const
export type GestoDaPausa = (typeof GESTOS_DA_PAUSA)[number]

function lerExpressoes(tabela: Record<string, unknown>): Boneco['expressoes'] {
  const tabelaDasChances = objeto(tabela, 'chances')
  const chances = {} as Record<Expressao, number>
  for (const nome of EXPRESSOES) chances[nome] = fracao(tabelaDasChances, nome)
  return { a_cada: positivo(tabela, 'a_cada'), segundos: positivo(tabela, 'segundos'), chances, sorrir_para_quem_ve: fracao(tabela, 'sorrir_para_quem_ve') }
}

function lerGestos(tabela: Record<string, unknown>): Boneco['gestos'] {
  const gestos = {} as Boneco['gestos']
  for (const nome of GESTOS_DA_PAUSA) {
    const gesto = objeto(tabela, nome)
    gestos[nome] = { chance: fracao(gesto, 'chance'), segundos: positivo(gesto, 'segundos') }
  }
  return gestos
}

/** As poses das surpresas do Luiz (o que provoca cada uma está no LEIA do JSON). */
export const POSES_DAS_SURPRESAS = ['agachar', 'pular', 'acenar', 'cintura', 'bracos_cruzados', 'balancar_cabeca', 'apontar', 'aplaudir', 'sentar', 'cochilar', 'susto'] as const
export type PoseDaSurpresa = (typeof POSES_DAS_SURPRESAS)[number]

/** O que o vaivém de uma pose mexe: o braço direito para os lados (acenar), os dois antebraços para dentro e para fora
    (aplaudir), a cabeça para os lados (dizer não) ou o peito e a cabeça devagar (respirar dormindo). */
export const VAIVENS = ['nenhum', 'braco_direito', 'maos', 'cabeca', 'respiracao'] as const
export type Vaivem = (typeof VAIVENS)[number]

/** Um braço numa pose, em graus: para a frente, para fora, a dobra do cotovelo e a torção para dentro. */
export type BracoNaPose = [number, number, number, number]

export interface PoseDoBoneco {
  entrada: number
  braco_esquerdo: BracoNaPose
  braco_direito: BracoNaPose
  /** A coxa para a frente e a dobra do joelho (negativa), em graus. */
  pernas: [number, number]
  tronco: number
  cabeca: number
  /** A altura do quadril em metros, ou null para a altura em que os pés tocam o chão. */
  altura_do_quadril: number | null
  rosto: Expressao | null
  vaivem: { onde: Vaivem; graus: number; por_segundo: number }
}

/** Um pulo do Luiz: quantos metros ele sobe e quanto dura, do chão ao chão. */
export interface PuloDoBoneco { altura: number; segundos: number }

/** As surpresas do Luiz, que ninguém anuncia (o que cada valor quer dizer está no LEIA do JSON). */
export interface Surpresas {
  imitar: { distancia: number; campo_de_visao: number; atraso: number; agachado: number; pulo: PuloDoBoneco; vezes_ate_cansar: number; esquecer: number; chance_de_cruzar: number; cansado: number }
  clique: { arrasto_maximo: number; acenar: number; janela: number; cliques_ate_irritar: number; cintura: number }
  filme: { segundos_entre_leituras: number; media_de_segundos: number; limiar: number; minimo: number; olhar: number; chance_de_apontar: number; intervalo_minimo: number; rosto: Expressao | null }
  aplauso: { segundos: number }
  cochilo: { espera: number; sentar: number; pulinho: PuloDoBoneco; susto: number }
  poses: Record<PoseDaSurpresa, PoseDoBoneco>
}

function lerRosto(tabela: Record<string, unknown>, onde: string): Expressao | null {
  const valor = tabela.rosto
  if (valor === null) return null
  const rosto = EXPRESSOES.find((nome) => nome === valor)
  if (rosto === undefined) throw new Error(`conteudo/sala-em-3d.json: "${onde}.rosto" deveria ser null ou um de ${EXPRESSOES.join(', ')}.`)
  return rosto
}

function numeros(valor: unknown, quantos: number, campo: string): number[] {
  if (!Array.isArray(valor) || valor.length !== quantos || !valor.every((n) => typeof n === 'number')) {
    throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser uma lista de ${quantos} números.`)
  }
  return valor as number[]
}

function lerPose(tabela: Record<string, unknown>, nome: PoseDaSurpresa): PoseDoBoneco {
  const onde = `surpresas.poses.${nome}`
  const braco = (lado: string): BracoNaPose => numeros(tabela[lado], 4, `${onde}.${lado}`) as BracoNaPose
  const altura = tabela.altura_do_quadril
  if (altura !== null && (typeof altura !== 'number' || !(altura > 0))) throw new Error(`conteudo/sala-em-3d.json: "${onde}.altura_do_quadril" deveria ser null ou um número maior que zero.`)
  const vaivem = objeto(tabela, 'vaivem')
  const lugar = VAIVENS.find((v) => v === vaivem.onde)
  if (lugar === undefined) throw new Error(`conteudo/sala-em-3d.json: "${onde}.vaivem.onde" deveria ser um de ${VAIVENS.join(', ')}.`)
  const graus = numero(vaivem, 'graus')
  const porSegundo = numero(vaivem, 'por_segundo')
  if (graus < 0 || porSegundo < 0) throw new Error(`conteudo/sala-em-3d.json: "${onde}.vaivem" deveria ter "graus" e "por_segundo" de zero para cima.`)
  return {
    entrada: positivo(tabela, 'entrada'),
    braco_esquerdo: braco('braco_esquerdo'),
    braco_direito: braco('braco_direito'),
    pernas: numeros(tabela.pernas, 2, `${onde}.pernas`) as [number, number],
    tronco: numero(tabela, 'tronco'),
    cabeca: numero(tabela, 'cabeca'),
    altura_do_quadril: altura,
    rosto: lerRosto(tabela, onde),
    vaivem: { onde: lugar, graus, por_segundo: porSegundo },
  }
}

function lerPulo(tabela: Record<string, unknown>): PuloDoBoneco {
  return { altura: positivo(tabela, 'altura'), segundos: positivo(tabela, 'segundos') }
}

function lerSurpresas(tabela: Record<string, unknown>): Surpresas {
  const imitar = objeto(tabela, 'imitar')
  const clique = objeto(tabela, 'clique')
  const filme = objeto(tabela, 'filme')
  const cochilo = objeto(tabela, 'cochilo')
  const poses = objeto(tabela, 'poses')
  return {
    imitar: {
      distancia: positivo(imitar, 'distancia'), campo_de_visao: positivo(imitar, 'campo_de_visao'), atraso: positivo(imitar, 'atraso'),
      agachado: positivo(imitar, 'agachado'), pulo: lerPulo(objeto(imitar, 'pulo')), vezes_ate_cansar: inteiro(imitar, 'vezes_ate_cansar'),
      esquecer: positivo(imitar, 'esquecer'), chance_de_cruzar: fracao(imitar, 'chance_de_cruzar'), cansado: positivo(imitar, 'cansado'),
    },
    clique: {
      arrasto_maximo: positivo(clique, 'arrasto_maximo'), acenar: positivo(clique, 'acenar'), janela: positivo(clique, 'janela'),
      cliques_ate_irritar: inteiro(clique, 'cliques_ate_irritar'), cintura: positivo(clique, 'cintura'),
    },
    filme: {
      segundos_entre_leituras: positivo(filme, 'segundos_entre_leituras'), media_de_segundos: positivo(filme, 'media_de_segundos'),
      limiar: positivo(filme, 'limiar'), minimo: fracao(filme, 'minimo'), olhar: positivo(filme, 'olhar'),
      chance_de_apontar: fracao(filme, 'chance_de_apontar'), intervalo_minimo: positivo(filme, 'intervalo_minimo'), rosto: lerRosto(filme, 'surpresas.filme'),
    },
    aplauso: { segundos: positivo(objeto(tabela, 'aplauso'), 'segundos') },
    cochilo: { espera: positivo(cochilo, 'espera'), sentar: positivo(cochilo, 'sentar'), pulinho: lerPulo(objeto(cochilo, 'pulinho')), susto: positivo(cochilo, 'susto') },
    poses: Object.fromEntries(POSES_DAS_SURPRESAS.map((nome) => [nome, lerPose(objeto(poses, nome), nome)])) as Record<PoseDaSurpresa, PoseDoBoneco>,
  }
}

/** As expressões do rosto da pessoa da tecla B, além do rosto parado. */
export const EXPRESSOES = ['sorriso', 'surpresa', 'desconfiado'] as const
export type Expressao = (typeof EXPRESSOES)[number]

export const PARTES_DA_ROUPA = ['pele', 'cabelo', 'camisa', 'calca', 'sapato', 'olho', 'pupila', 'boca'] as const
export type ParteDaRoupa = typeof PARTES_DA_ROUPA[number]

/** A pessoa que anda pela sala com a tecla B, para dar a escala (o que cada valor quer dizer está no LEIA do JSON). */
export interface Boneco {
  altura: number
  cabecas: number
  velocidade: number
  margem: number
  atras: number
  espaco: number
  desvio: number
  passo: number
  balanco: number
  joelho: number
  bracos: number
  sombra_de_contato: { forca: number; tamanho: number }
  giro: number
  pausa: { minima: number; maxima: number }
  olhar: { parado: number; andando: number; segundos: number; para_quem_ve: number }
  gestos: Record<GestoDaPausa, { chance: number; segundos: number }>
  expressoes: { a_cada: number; segundos: number; chances: Record<Expressao, number>; sorrir_para_quem_ve: number }
  olhos: { alcance: number; segundos: number; piscar_a_cada: number; piscada: number }
  cores: Record<ParteDaRoupa, Luz>
  luz_propria: number
  ligado_de_partida: boolean
  surpresas: Surpresas
}

/** A luz da projeção na sala (o que cada valor quer dizer está no LEIA do JSON). */
export interface LuzDaSala {
  nivel_do_preto: number
  /** A faixa entre o alto das telas e o forro, e o forro, pintados de escuro: a altura dela, em metros, a cor da tinta e
      quanto ela devolve da luz que chega (de 0 a 1). */
  acima_das_telas: { altura: number; cor: Luz; refletancia: number }
  pontos_do_teto_por_metro: number
  pedacos_por_parede: number
  cor_no_teto: number
  porta: number
  cores_por_segundo: number
  tempo_da_luz: number
  brilho: { forca: number; raio: number; limiar: number; resolucao: number }
  entre_telas: { das_paredes: number; reflexo: number; alcance: number }
  feixe: Feixe
  ofuscamento: Ofuscamento
  projetores: {
    por_tela: Record<NomeDaTela, number>
    pixels: [number, number]
    queda_nas_bordas: number
    juncao: { largura: number; brilho: number }
    grade: { forca: number; linha: number }
    diferenca_de_cor: number
    costura: { largura: number; forca: number }
    /** O fluxo de cada projetor, em lúmens, nos das paredes e nos do piso, e a iluminância, em lux, que vale 1 na vista. */
    brilho: { lumens_das_paredes: number; lumens_do_piso: number; referencia: number }
    /** O desfoque e a franja de cor nos cantos da imagem de cada projetor, em pixels dele. */
    foco: { desfoque: number; franja: number }
  }
  piso_de_lado: { brilho: number; contraste: number }
  sombra: { acima_do_olho: number; raio_nos_pes: number; raio_no_tronco: number; suavidade: number; lente: number; forca: number }
  equipamentos: Equipamentos
  luzes_do_teto: LuzesDoTeto
  adaptacao: {
    luminancia_alvo: number
    exposicao_minima: number
    exposicao_maxima: number
    segundos_para_o_escuro: number
    segundos_para_o_claro: number
  }
}

/** As formas da peça de uma luminária no forro: um disco (o `tamanho` é o diâmetro) ou um quadrado (o lado). */
export const FORMAS_DA_LUMINARIA = ['redonda', 'quadrada'] as const
export type FormaDaLuminaria = (typeof FORMAS_DA_LUMINARIA)[number]

/** As luzes do teto, acesas quando a sala precisa (o que cada valor quer dizer está no LEIA do JSON). */
export interface LuzesDoTeto {
  ligadas_de_partida: boolean
  /** O meio de cada luminária no forro, em metros a partir do centro da sala. */
  luminarias: { x: number; y: number }[]
  forma: FormaDaLuminaria
  tamanho: number
  cor: Luz
  cor_apagada: Luz
  lumens: number
  facho: number
  brilho_maximo_da_peca: number
  sombra: number
  pontos_por_metro: number
  exposicao_minima: number
}

function lerLuzesDoTeto(tabela: Record<string, unknown>): LuzesDoTeto {
  const forma = FORMAS_DA_LUMINARIA.find((nome) => nome === tabela.forma)
  if (forma === undefined) throw new Error(`conteudo/sala-em-3d.json: "luzes_do_teto.forma" deveria ser um de ${FORMAS_DA_LUMINARIA.join(', ')}.`)
  const luminarias = lista(tabela, 'luminarias').map((item) => ({ x: numero(item, 'x'), y: numero(item, 'y') }))
  if (luminarias.length === 0) throw new Error('conteudo/sala-em-3d.json: "luzes_do_teto.luminarias" deveria ter pelo menos uma luminária.')
  const luzes: LuzesDoTeto = {
    ligadas_de_partida: logico(tabela, 'ligadas_de_partida'),
    luminarias,
    forma,
    tamanho: positivo(tabela, 'tamanho'),
    cor: cor(tabela.cor, 'luzes_do_teto.cor'),
    cor_apagada: cor(tabela.cor_apagada, 'luzes_do_teto.cor_apagada'),
    lumens: positivo(tabela, 'lumens'),
    facho: naoNegativo(tabela, 'facho'),
    brilho_maximo_da_peca: positivo(tabela, 'brilho_maximo_da_peca'),
    sombra: fracao(tabela, 'sombra'),
    pontos_por_metro: positivo(tabela, 'pontos_por_metro'),
    exposicao_minima: positivo(tabela, 'exposicao_minima'),
  }
  if (luminanciaDaCor(luzes.cor) <= 0) throw new Error('conteudo/sala-em-3d.json: "luzes_do_teto.cor" deveria ter algum brilho.')
  return luzes
}

/** O cone de luz de cada projetor no ar (o que cada valor quer dizer está no LEIA do JSON). */
export interface Feixe { forca: number; nevoa: number; angulo: number; amostras: number; aumento_maximo: number; sombra: boolean; resolucao: number }

function lerFeixe(tabela: Record<string, unknown>): Feixe {
  const angulo = fracao(tabela, 'angulo')
  if (angulo >= 1) throw new Error('conteudo/sala-em-3d.json: "feixe.angulo" deveria ficar abaixo de 1.')
  const aumentoMaximo = positivo(tabela, 'aumento_maximo')
  if (aumentoMaximo < 1) throw new Error('conteudo/sala-em-3d.json: "feixe.aumento_maximo" deveria ser 1 ou mais.')
  return { forca: positivo(tabela, 'forca'), nevoa: positivo(tabela, 'nevoa'), angulo, amostras: inteiro(tabela, 'amostras'), aumento_maximo: aumentoMaximo, sombra: logico(tabela, 'sombra'), resolucao: fracaoPositiva(tabela, 'resolucao') }
}

/** O clarão de olhar para a lente de dentro do feixe (o que cada valor quer dizer está no LEIA do JSON). */
export interface Ofuscamento { forca: number; angulo: number; distancia: number; aumento_maximo: number; borda: number; tamanho: number; veu: number; na_adaptacao: number }

function lerOfuscamento(tabela: Record<string, unknown>): Ofuscamento {
  const angulo = positivo(tabela, 'angulo')
  if (angulo >= 90) throw new Error('conteudo/sala-em-3d.json: "ofuscamento.angulo" deveria ficar abaixo de 90 graus.')
  const tamanho = positivo(tabela, 'tamanho')
  if (tamanho >= 90) throw new Error('conteudo/sala-em-3d.json: "ofuscamento.tamanho" deveria ficar abaixo de 90 graus.')
  const aumentoMaximo = positivo(tabela, 'aumento_maximo')
  if (aumentoMaximo < 1) throw new Error('conteudo/sala-em-3d.json: "ofuscamento.aumento_maximo" deveria ser 1 ou mais.')
  return {
    forca: positivo(tabela, 'forca'), angulo, distancia: positivo(tabela, 'distancia'), aumento_maximo: aumentoMaximo,
    borda: positivo(tabela, 'borda'), tamanho, veu: fracao(tabela, 'veu'), na_adaptacao: fracao(tabela, 'na_adaptacao'),
  }
}

function positivo(tabela: Record<string, unknown>, campo: string): number {
  const valor = tabela[campo]
  if (typeof valor !== 'number' || !(valor > 0)) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um número maior que zero.`)
  return valor
}

function naoNegativo(tabela: Record<string, unknown>, campo: string): number {
  const valor = tabela[campo]
  if (typeof valor !== 'number' || valor < 0) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um número de zero para cima.`)
  return valor
}

function fracao(tabela: Record<string, unknown>, campo: string): number {
  const valor = tabela[campo]
  if (typeof valor !== 'number' || valor < 0 || valor > 1) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um número de 0 a 1.`)
  return valor
}

function fracaoPositiva(tabela: Record<string, unknown>, campo: string): number {
  const valor = fracao(tabela, campo)
  if (valor === 0) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser maior que zero.`)
  return valor
}

function objeto(tabela: Record<string, unknown>, campo: string): Record<string, unknown> {
  const valor = tabela[campo]
  if (typeof valor !== 'object' || valor === null) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um objeto.`)
  return valor as Record<string, unknown>
}

function inteiro(tabela: Record<string, unknown>, campo: string): number {
  const valor = positivo(tabela, campo)
  if (!Number.isInteger(valor)) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um número inteiro.`)
  return valor
}

function par(valor: unknown, campo: string): [number, number] {
  if (!Array.isArray(valor) || valor.length !== 2 || !valor.every((n) => typeof n === 'number')) {
    throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um par de números.`)
  }
  return [valor[0] as number, valor[1] as number]
}

function lerProjetores(tabela: Record<string, unknown>): LuzDaSala['projetores'] {
  const porTela = objeto(tabela, 'por_tela')
  const pixels = par(tabela.pixels, 'pixels')
  if (!pixels.every((n) => Number.isInteger(n) && n > 0)) throw new Error('conteudo/sala-em-3d.json: "pixels" deveria ser dois inteiros maiores que zero.')
  const juncao = objeto(tabela, 'juncao')
  const grade = objeto(tabela, 'grade')
  return {
    por_tela: { A: inteiro(porTela, 'A'), B: inteiro(porTela, 'B'), C: inteiro(porTela, 'C'), D: inteiro(porTela, 'D'), piso: inteiro(porTela, 'piso') },
    pixels,
    queda_nas_bordas: fracao(tabela, 'queda_nas_bordas'),
    juncao: { largura: positivo(juncao, 'largura'), brilho: fracao(juncao, 'brilho') },
    grade: { forca: fracao(grade, 'forca'), linha: fracao(grade, 'linha') },
    diferenca_de_cor: fracao(tabela, 'diferenca_de_cor'),
    costura: { largura: positivo(objeto(tabela, 'costura'), 'largura'), forca: fracao(objeto(tabela, 'costura'), 'forca') },
    foco: { desfoque: naoNegativo(objeto(tabela, 'foco'), 'desfoque'), franja: naoNegativo(objeto(tabela, 'foco'), 'franja') },
    brilho: { lumens_das_paredes: positivo(objeto(tabela, 'brilho'), 'lumens_das_paredes'), lumens_do_piso: positivo(objeto(tabela, 'brilho'), 'lumens_do_piso'), referencia: positivo(objeto(tabela, 'brilho'), 'referencia') },
  }
}

function numero(tabela: Record<string, unknown>, campo: string): number {
  const valor = tabela[campo]
  if (typeof valor !== 'number') throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um número.`)
  return valor
}

function cor(valor: unknown, campo: string): Luz {
  if (!Array.isArray(valor) || valor.length !== 3 || !valor.every((n) => typeof n === 'number' && n >= 0 && n <= 1)) {
    throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser uma cor [r, g, b] de 0 a 1.`)
  }
  return [valor[0] as number, valor[1] as number, valor[2] as number]
}

function lista(tabela: Record<string, unknown>, campo: string): Record<string, unknown>[] {
  const valor = tabela[campo]
  if (!Array.isArray(valor) || !valor.every((item) => typeof item === 'object' && item !== null)) {
    throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser uma lista de objetos.`)
  }
  return valor as Record<string, unknown>[]
}

function lugarDaPeca(tabela: Record<string, unknown>): LugarDaPeca {
  return { x: numero(tabela, 'x'), y: numero(tabela, 'y'), z: positivo(tabela, 'z'), rumo: numero(tabela, 'rumo') }
}

function formaDaPeca(tabela: Record<string, unknown>, campo: string): FormaDaPeca {
  const forma = objeto(tabela, campo)
  const tamanho = forma.tamanho
  if (!Array.isArray(tamanho) || tamanho.length !== 3 || !tamanho.every((n) => typeof n === 'number' && n > 0)) {
    throw new Error(`conteudo/sala-em-3d.json: "${campo}.tamanho" deveria ser [largura, altura, fundo], em metros.`)
  }
  return { tamanho: [tamanho[0] as number, tamanho[1] as number, tamanho[2] as number], cor: cor(forma.cor, `${campo}.cor`) }
}

const TELAS: readonly NomeDaTela[] = [...PAREDES, 'piso']

function cores(tabela: Record<string, unknown>, onde: string): Record<ParteDaRoupa, Luz> {
  return Object.fromEntries(PARTES_DA_ROUPA.map((parte) => [parte, cor(tabela[parte], `${onde}.${parte}`)])) as Record<ParteDaRoupa, Luz>
}

function lerCorpoDeQuemVe(tabela: Record<string, unknown>): Equipamentos['corpo_de_quem_ve'] {
  return { cores: cores(objeto(tabela, 'cores'), 'corpo_de_quem_ve.cores'), atras_do_olho: positivo(tabela, 'atras_do_olho'), olho_acima_do_pescoco: positivo(tabela, 'olho_acima_do_pescoco') }
}

function lerBoneco(tabela: Record<string, unknown>): Boneco {
  return {
    altura: positivo(tabela, 'altura'),
    cabecas: positivo(tabela, 'cabecas'),
    velocidade: positivo(tabela, 'velocidade'),
    margem: positivo(tabela, 'margem'),
    atras: positivo(tabela, 'atras'),
    espaco: positivo(tabela, 'espaco'),
    desvio: positivo(tabela, 'desvio'),
    passo: positivo(tabela, 'passo'),
    balanco: positivo(tabela, 'balanco'),
    joelho: positivo(tabela, 'joelho'),
    bracos: positivo(tabela, 'bracos'),
    sombra_de_contato: { forca: fracao(objeto(tabela, 'sombra_de_contato'), 'forca'), tamanho: positivo(objeto(tabela, 'sombra_de_contato'), 'tamanho') },
    giro: positivo(tabela, 'giro'),
    pausa: { minima: positivo(objeto(tabela, 'pausa'), 'minima'), maxima: positivo(objeto(tabela, 'pausa'), 'maxima') },
    olhar: { parado: positivo(objeto(tabela, 'olhar'), 'parado'), andando: positivo(objeto(tabela, 'olhar'), 'andando'), segundos: positivo(objeto(tabela, 'olhar'), 'segundos'), para_quem_ve: fracao(objeto(tabela, 'olhar'), 'para_quem_ve') },
    olhos: { alcance: positivo(objeto(tabela, 'olhos'), 'alcance'), segundos: positivo(objeto(tabela, 'olhos'), 'segundos'), piscar_a_cada: positivo(objeto(tabela, 'olhos'), 'piscar_a_cada'), piscada: positivo(objeto(tabela, 'olhos'), 'piscada') },
    gestos: lerGestos(objeto(tabela, 'gestos')),
    expressoes: lerExpressoes(objeto(tabela, 'expressoes')),
    cores: cores(objeto(tabela, 'cores'), 'boneco.cores'),
    luz_propria: fracao(tabela, 'luz_propria'),
    ligado_de_partida: logico(tabela, 'ligado_de_partida'),
    surpresas: lerSurpresas(objeto(tabela, 'surpresas')),
  }
}

function lerImagemNasPessoas(tabela: Record<string, unknown>): Equipamentos['imagem_nas_pessoas'] {
  const queda = numero(tabela, 'queda')
  if (queda < 0) throw new Error('conteudo/sala-em-3d.json: "queda" deveria ser um número de 0 para cima.')
  const aumentoMaximo = positivo(tabela, 'aumento_maximo')
  if (aumentoMaximo < 1) throw new Error('conteudo/sala-em-3d.json: "aumento_maximo" deveria ser 1 ou mais.')
  return { forca: positivo(tabela, 'forca'), queda, aumento_maximo: aumentoMaximo, borda: positivo(tabela, 'borda') }
}

function lerEquipamentos(tabela: Record<string, unknown>): Equipamentos {
  const barra = objeto(tabela, 'barra_da_porta')
  const moldura = objeto(tabela, 'moldura_da_porta')
  return {
    refletancia: fracao(tabela, 'refletancia'),
    luz_nas_pessoas: { das_paredes: positivo(objeto(tabela, 'luz_nas_pessoas'), 'das_paredes'), do_piso: positivo(objeto(tabela, 'luz_nas_pessoas'), 'do_piso'), do_teto: positivo(objeto(tabela, 'luz_nas_pessoas'), 'do_teto') },
    imagem_nas_pessoas: lerImagemNasPessoas(objeto(tabela, 'imagem_nas_pessoas')),
    boneco: lerBoneco(objeto(tabela, 'boneco')),
    corpo_de_quem_ve: lerCorpoDeQuemVe(objeto(tabela, 'corpo_de_quem_ve')),
    barra_da_porta: { espessura: positivo(barra, 'espessura'), afastamento: positivo(barra, 'afastamento'), cor: cor(barra.cor, 'barra_da_porta.cor') },
    moldura_da_porta: { largura: positivo(moldura, 'largura'), relevo: positivo(moldura, 'relevo'), relevo_do_encosto: positivo(moldura, 'relevo_do_encosto'), luz_na_frente: fracao(moldura, 'luz_na_frente'), luz_nos_lados: fracao(moldura, 'luz_nos_lados') },
    projetor: formaDaPeca(tabela, 'projetor'),
    caixa: formaDaPeca(tabela, 'caixa'),
    vao_no_forro: { largura: positivo(objeto(tabela, 'vao_no_forro'), 'largura'), comprimento: positivo(objeto(tabela, 'vao_no_forro'), 'comprimento'), profundidade: positivo(objeto(tabela, 'vao_no_forro'), 'profundidade') },
    projetores: lista(tabela, 'projetores').map((item) => {
      const tela = TELAS.find((nome) => nome === item.tela)
      if (tela === undefined) throw new Error(`conteudo/sala-em-3d.json: a "tela" de cada projetor deveria ser uma de ${TELAS.join(', ')}.`)
      const inclinacao = numero(item, 'inclinacao')
      if (inclinacao < -90 || inclinacao > 90) throw new Error('conteudo/sala-em-3d.json: a "inclinacao" de cada projetor deveria ficar entre −90 (para baixo) e 90 (para cima).')
      return { ...lugarDaPeca(item), inclinacao, tela }
    }),
    caixas: lerCaixas(lista(tabela, 'caixas')),
  }
}

function lerCaixas(itens: Record<string, unknown>[]): CaixaDeSom[] {
  const vistas = new Set<NomeDaCaixa>()
  return itens.map((item) => {
    const nome = CAIXAS_DE_SOM.find((n) => n === item.nome)
    if (nome === undefined) throw new Error(`conteudo/sala-em-3d.json: o "nome" de cada caixa deveria ser um de ${CAIXAS_DE_SOM.join(', ')}.`)
    if (vistas.has(nome)) throw new Error(`conteudo/sala-em-3d.json: a caixa "${nome}" aparece duas vezes em "caixas".`)
    vistas.add(nome)
    return { ...lugarDaPeca(item), nome, visivel: logico(item, 'visivel') }
  })
}

function lerSombra(tabela: Record<string, unknown>): LuzDaSala['sombra'] {
  return {
    acima_do_olho: positivo(tabela, 'acima_do_olho'),
    raio_nos_pes: positivo(tabela, 'raio_nos_pes'),
    raio_no_tronco: positivo(tabela, 'raio_no_tronco'),
    suavidade: positivo(tabela, 'suavidade'),
    lente: positivo(tabela, 'lente'),
    forca: fracao(tabela, 'forca'),
  }
}

function lerAdaptacao(tabela: Record<string, unknown>): LuzDaSala['adaptacao'] {
  const adaptacao = {
    luminancia_alvo: positivo(tabela, 'luminancia_alvo'),
    exposicao_minima: positivo(tabela, 'exposicao_minima'),
    exposicao_maxima: positivo(tabela, 'exposicao_maxima'),
    segundos_para_o_escuro: positivo(tabela, 'segundos_para_o_escuro'),
    segundos_para_o_claro: positivo(tabela, 'segundos_para_o_claro'),
  }
  if (adaptacao.exposicao_minima > adaptacao.exposicao_maxima) throw new Error('conteudo/sala-em-3d.json: "exposicao_minima" deveria ficar abaixo de "exposicao_maxima".')
  return adaptacao
}

function lerLuz(tabela: Record<string, unknown>): LuzDaSala {
  const brilho = objeto(tabela, 'brilho')
  const entreTelas = objeto(tabela, 'entre_telas')
  const luz: LuzDaSala = {
    nivel_do_preto: fracao(tabela, 'nivel_do_preto'),
    acima_das_telas: { altura: positivo(objeto(tabela, 'acima_das_telas'), 'altura'), cor: cor(objeto(tabela, 'acima_das_telas').cor, 'acima_das_telas.cor'), refletancia: fracao(objeto(tabela, 'acima_das_telas'), 'refletancia') },
    pontos_do_teto_por_metro: positivo(tabela, 'pontos_do_teto_por_metro'),
    pedacos_por_parede: positivo(tabela, 'pedacos_por_parede'),
    cor_no_teto: fracao(tabela, 'cor_no_teto'),
    porta: fracao(tabela, 'porta'),
    cores_por_segundo: positivo(tabela, 'cores_por_segundo'),
    tempo_da_luz: positivo(tabela, 'tempo_da_luz'),
    brilho: { forca: positivo(brilho, 'forca'), raio: fracao(brilho, 'raio'), limiar: fracao(brilho, 'limiar'), resolucao: fracaoPositiva(brilho, 'resolucao') },
    entre_telas: { das_paredes: fracao(entreTelas, 'das_paredes'), reflexo: fracao(entreTelas, 'reflexo'), alcance: positivo(entreTelas, 'alcance') },
    feixe: lerFeixe(objeto(tabela, 'feixe')),
    ofuscamento: lerOfuscamento(objeto(tabela, 'ofuscamento')),
    projetores: lerProjetores(objeto(tabela, 'projetores')),
    sombra: lerSombra(objeto(tabela, 'sombra')),
    piso_de_lado: { brilho: fracao(objeto(tabela, 'piso_de_lado'), 'brilho'), contraste: fracao(objeto(tabela, 'piso_de_lado'), 'contraste') },
    equipamentos: lerEquipamentos(objeto(tabela, 'equipamentos')),
    luzes_do_teto: lerLuzesDoTeto(objeto(tabela, 'luzes_do_teto')),
    adaptacao: lerAdaptacao(objeto(tabela, 'adaptacao')),
  }
  if (luz.luzes_do_teto.exposicao_minima > luz.adaptacao.exposicao_maxima) {
    throw new Error('conteudo/sala-em-3d.json: "luzes_do_teto.exposicao_minima" deveria ficar abaixo de "adaptacao.exposicao_maxima".')
  }
  /* O brilho que o Luiz vê no filme sai da mesma medida da luz das telas: não dá para lê-lo mais vezes que ela. */
  if (luz.equipamentos.boneco.surpresas.filme.segundos_entre_leituras < 1 / luz.cores_por_segundo) {
    throw new Error('conteudo/sala-em-3d.json: "surpresas.filme.segundos_entre_leituras" deveria ser pelo menos 1 / "cores_por_segundo", porque a leitura usa a mesma medida da luz.')
  }
  return luz
}

function lerComoAndar(tabela: unknown): ComoAndar {
  if (typeof tabela !== 'object' || tabela === null) throw new Error('conteudo/sala-em-3d.json deveria ser um objeto.')
  const campos = tabela as Record<string, unknown>
  return {
    campo: positivo(campos, 'campo'),
    campo_minimo: positivo(campos, 'campo_minimo'),
    campo_maximo: positivo(campos, 'campo_maximo'),
    passo_do_campo: positivo(campos, 'passo_do_campo'),
    campo_por_pinca: positivo(campos, 'campo_por_pinca'),
    velocidade: positivo(campos, 'velocidade'),
    rapido: positivo(campos, 'rapido'),
    inercia: positivo(campos, 'inercia'),
    margem: positivo(campos, 'margem'),
    sensibilidade: positivo(campos, 'sensibilidade'),
    giro: positivo(campos, 'giro'),
    pulo: positivo(campos, 'pulo'),
    gravidade: positivo(campos, 'gravidade'),
    agachar: { descida: positivo(objeto(campos, 'agachar'), 'descida'), segundos: positivo(objeto(campos, 'agachar'), 'segundos') },
    balanco: { altura: positivo(objeto(campos, 'balanco'), 'altura'), comprimento_do_passo: positivo(objeto(campos, 'balanco'), 'comprimento_do_passo') },
    linhas_de_partida: logico(campos, 'linhas_de_partida'),
    alavanca_de_toque: { parte_da_tela: fracaoPositiva(objeto(campos, 'alavanca_de_toque'), 'parte_da_tela'), pixels_ate_a_velocidade_cheia: positivo(objeto(campos, 'alavanca_de_toque'), 'pixels_ate_a_velocidade_cheia') },
  }
}

function logico(tabela: Record<string, unknown>, campo: string): boolean {
  const valor = tabela[campo]
  if (typeof valor !== 'boolean') throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser true ou false.`)
  return valor
}

/** Como o feixe dos projetores sai no RV: `nenhum`; `passo`, a imagem à parte de fora do RV; `peca`, o cone desenhado
    junto com a sala, com a cor da imagem do projetor. */
export const FEIXES_NO_RV = ['nenhum', 'passo', 'peca'] as const
export type FeixeNoRV = (typeof FEIXES_NO_RV)[number]
/** Como o brilho sai no RV: `nenhum`; `passo`, o brilho da vista fora do RV; `halo`, um halo pronto em volta das lentes. */
export const BRILHOS_NO_RV = ['nenhum', 'passo', 'halo'] as const
export type BrilhoNoRV = (typeof BRILHOS_NO_RV)[number]

/** As ações que os botões dos controles dos óculos chamam no RV, as mesmas das teclas e dos botões da vista. */
export const ACOES_NO_RV = ['tocar_ou_pausar', 'luzes_do_teto', 'luiz', 'centro', 'pular'] as const
export type AcaoNoRV = (typeof ACOES_NO_RV)[number]
/** A mão do controle dos óculos. */
export const MAOS_NO_RV = ['esquerda', 'direita'] as const
export type MaoNoRV = (typeof MAOS_NO_RV)[number]
/** Quantos botões o mapeamento `xr-standard` dos controles dos óculos tem. */
const BOTOES_DO_XR_STANDARD = 7

/** A vista nos óculos de realidade virtual (o que cada valor quer dizer está no LEIA do JSON). */
export interface RealidadeVirtual {
  escala_da_imagem: number
  quadros_por_segundo: number
  foveacao: number
  olho_na_altura_da_sala: boolean
  zona_morta: number
  brilho: { modo: BrilhoNoRV; resolucao: number; halo: { tamanho: number; forca: number; fundo: number } }
  feixe: { modo: FeixeNoRV; resolucao: number; amostras: number; forca: number; sombra: boolean; borda: number; perto_da_lente: number }
  ofuscamento: boolean
  botoes: Record<AcaoNoRV, { mao: MaoNoRV; botao: number }>
  /** Sair do RV: segurar o `botao` da `mao` por `segundos`. */
  sair: { mao: MaoNoRV; botao: number; segundos: number }
}

function lerBotaoDoRV(tabela: Record<string, unknown>, acao: AcaoNoRV): { mao: MaoNoRV; botao: number } {
  const campos = objeto(tabela, acao)
  const mao = MAOS_NO_RV.find((nome) => nome === campos.mao)
  if (mao === undefined) throw new Error(`conteudo/sala-em-3d.json: "rv.botoes.${acao}.mao" deveria ser um de ${MAOS_NO_RV.join(', ')}.`)
  const botao = campos.botao
  if (typeof botao !== 'number' || !Number.isInteger(botao) || botao < 0 || botao >= BOTOES_DO_XR_STANDARD) {
    throw new Error(`conteudo/sala-em-3d.json: "rv.botoes.${acao}.botao" deveria ser o número de um botão do mapeamento xr-standard, de 0 a ${BOTOES_DO_XR_STANDARD - 1}.`)
  }
  return { mao, botao }
}

function lerRealidadeVirtual(tabela: Record<string, unknown>): RealidadeVirtual {
  const brilho = objeto(tabela, 'brilho')
  const halo = objeto(brilho, 'halo')
  const feixe = objeto(tabela, 'feixe')
  const zonaMorta = fracao(tabela, 'zona_morta')
  if (zonaMorta >= 1) throw new Error('conteudo/sala-em-3d.json: "rv.zona_morta" deveria ficar abaixo de 1.')
  const modoDoBrilho = BRILHOS_NO_RV.find((nome) => nome === brilho.modo)
  if (modoDoBrilho === undefined) throw new Error(`conteudo/sala-em-3d.json: "rv.brilho.modo" deveria ser um de ${BRILHOS_NO_RV.join(', ')}.`)
  const modoDoFeixe = FEIXES_NO_RV.find((nome) => nome === feixe.modo)
  if (modoDoFeixe === undefined) throw new Error(`conteudo/sala-em-3d.json: "rv.feixe.modo" deveria ser um de ${FEIXES_NO_RV.join(', ')}.`)
  const tamanhoDoHalo = positivo(halo, 'tamanho')
  if (tamanhoDoHalo >= 90) throw new Error('conteudo/sala-em-3d.json: "rv.brilho.halo.tamanho" deveria ficar abaixo de 90 graus.')
  const botoes = lerBotoesDoRV(objeto(tabela, 'botoes'))
  const sair = lerSair(objeto(tabela, 'sair'))
  if (ACOES_NO_RV.some((acao) => botoes[acao].mao === sair.mao && botoes[acao].botao === sair.botao)) {
    throw new Error('conteudo/sala-em-3d.json: "rv.sair" usa o mesmo botão de uma ação de "rv.botoes".')
  }
  return {
    escala_da_imagem: positivo(tabela, 'escala_da_imagem'),
    quadros_por_segundo: positivo(tabela, 'quadros_por_segundo'),
    foveacao: fracao(tabela, 'foveacao'),
    olho_na_altura_da_sala: logico(tabela, 'olho_na_altura_da_sala'),
    zona_morta: zonaMorta,
    brilho: { modo: modoDoBrilho, resolucao: fracaoPositiva(brilho, 'resolucao'), halo: { tamanho: tamanhoDoHalo, forca: positivo(halo, 'forca'), fundo: fracao(halo, 'fundo') } },
    feixe: { modo: modoDoFeixe, resolucao: fracaoPositiva(feixe, 'resolucao'), amostras: inteiro(feixe, 'amostras'), forca: positivo(feixe, 'forca'), sombra: logico(feixe, 'sombra'), borda: positivo(feixe, 'borda'), perto_da_lente: positivo(feixe, 'perto_da_lente') },
    ofuscamento: logico(tabela, 'ofuscamento'),
    botoes,
    sair,
  }
}

function lerSair(tabela: Record<string, unknown>): { mao: MaoNoRV; botao: number; segundos: number } {
  const mao = MAOS_NO_RV.find((nome) => nome === tabela.mao)
  if (mao === undefined) throw new Error(`conteudo/sala-em-3d.json: "rv.sair.mao" deveria ser um de ${MAOS_NO_RV.join(', ')}.`)
  const botao = tabela.botao
  if (typeof botao !== 'number' || !Number.isInteger(botao) || botao < 0 || botao >= BOTOES_DO_XR_STANDARD) {
    throw new Error(`conteudo/sala-em-3d.json: "rv.sair.botao" deveria ser o número de um botão do mapeamento xr-standard, de 0 a ${BOTOES_DO_XR_STANDARD - 1}.`)
  }
  return { mao, botao, segundos: positivo(tabela, 'segundos') }
}

function lerBotoesDoRV(tabela: Record<string, unknown>): Record<AcaoNoRV, { mao: MaoNoRV; botao: number }> {
  const botoes = Object.fromEntries(ACOES_NO_RV.map((acao) => [acao, lerBotaoDoRV(tabela, acao)])) as Record<AcaoNoRV, { mao: MaoNoRV; botao: number }>
  const usados = ACOES_NO_RV.map((acao) => `${botoes[acao].mao}:${botoes[acao].botao}`)
  if (new Set(usados).size !== usados.length) throw new Error('conteudo/sala-em-3d.json: em "rv.botoes", duas ações usam o mesmo botão da mesma mão.')
  return botoes
}

export const COMO_ANDAR: ComoAndar = lerComoAndar(bruto)
export const RV: RealidadeVirtual = lerRealidadeVirtual(objeto(bruto as Record<string, unknown>, 'rv'))

/** A vista dividida para os óculos de papelão (o que cada valor quer dizer está no LEIA do JSON). */
export interface OculosNoCelular { distancia_entre_os_olhos: number; campo: number; distorcao: { k1: number; k2: number } }

function lerOculosNoCelular(tabela: Record<string, unknown>): OculosNoCelular {
  const campo = positivo(tabela, 'campo')
  if (campo >= 180) throw new Error('conteudo/sala-em-3d.json: "oculos_no_celular.campo" deveria ficar abaixo de 180 graus.')
  const distorcao = objeto(tabela, 'distorcao')
  return { distancia_entre_os_olhos: positivo(tabela, 'distancia_entre_os_olhos'), campo, distorcao: { k1: naoNegativo(distorcao, 'k1'), k2: naoNegativo(distorcao, 'k2') } }
}

export const OCULOS_NO_CELULAR: OculosNoCelular = lerOculosNoCelular(objeto(bruto as Record<string, unknown>, 'oculos_no_celular'))

/** As ações dos botões do controle de videogame, cada uma igual a uma tecla ou a um botão da vista. */
export const ACOES_DO_CONTROLE = ['pular', 'agachar', 'correr', 'luiz', 'luzes_do_teto', 'tocar_ou_pausar', 'centro', 'tela_cheia'] as const
export type AcaoDoControle = (typeof ACOES_DO_CONTROLE)[number]
/** Quantos botões tem o mapeamento padrão da Gamepad API. */
const BOTOES_DO_MAPEAMENTO_PADRAO = 17

/** O controle de videogame (o que cada valor quer dizer está no LEIA do JSON). */
export interface ControleDeVideogame {
  zona_morta: number
  curva: number
  olhar_graus_por_segundo: number
  inverter_vertical: boolean
  zoom: { afastar: number; aproximar: number; graus_por_segundo: number }
  botoes: Record<AcaoDoControle, number>
  nomes_dos_botoes: string[]
  nomes_das_alavancas: { esquerda: string; direita: string }
}

function botao(tabela: Record<string, unknown>, campo: string): number {
  const valor = tabela[campo]
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 0 || valor >= BOTOES_DO_MAPEAMENTO_PADRAO) {
    throw new Error(`conteudo/sala-em-3d.json: "controle...${campo}" deveria ser o número de um botão do mapeamento padrão, de 0 a ${BOTOES_DO_MAPEAMENTO_PADRAO - 1}.`)
  }
  return valor
}

function texto(tabela: Record<string, unknown>, campo: string): string {
  const valor = tabela[campo]
  if (typeof valor !== 'string' || valor.length === 0) throw new Error(`conteudo/sala-em-3d.json: "${campo}" deveria ser um texto.`)
  return valor
}

function lerControle(tabela: Record<string, unknown>): ControleDeVideogame {
  const zonaMorta = fracao(tabela, 'zona_morta')
  if (zonaMorta >= 1) throw new Error('conteudo/sala-em-3d.json: "controle.zona_morta" deveria ficar abaixo de 1.')
  const zoom = objeto(tabela, 'zoom')
  const tabelaDosBotoes = objeto(tabela, 'botoes')
  const botoes = Object.fromEntries(ACOES_DO_CONTROLE.map((acao) => [acao, botao(tabelaDosBotoes, acao)])) as Record<AcaoDoControle, number>
  const usados = [...Object.values(botoes), botao(zoom, 'afastar'), botao(zoom, 'aproximar')]
  if (new Set(usados).size !== usados.length) throw new Error('conteudo/sala-em-3d.json: em "controle", dois de "botoes" e "zoom" usam o mesmo botão.')
  const nomes = tabela.nomes_dos_botoes
  if (!Array.isArray(nomes) || nomes.length !== BOTOES_DO_MAPEAMENTO_PADRAO || !nomes.every((nome) => typeof nome === 'string' && nome.length > 0)) {
    throw new Error(`conteudo/sala-em-3d.json: "controle.nomes_dos_botoes" deveria ter os ${BOTOES_DO_MAPEAMENTO_PADRAO} nomes dos botões do mapeamento padrão, na ordem.`)
  }
  const alavancas = objeto(tabela, 'nomes_das_alavancas')
  return {
    zona_morta: zonaMorta,
    curva: positivo(tabela, 'curva'),
    olhar_graus_por_segundo: positivo(tabela, 'olhar_graus_por_segundo'),
    inverter_vertical: logico(tabela, 'inverter_vertical'),
    zoom: { afastar: botao(zoom, 'afastar'), aproximar: botao(zoom, 'aproximar'), graus_por_segundo: positivo(zoom, 'graus_por_segundo') },
    botoes,
    nomes_dos_botoes: nomes as string[],
    nomes_das_alavancas: { esquerda: texto(alavancas, 'esquerda'), direita: texto(alavancas, 'direita') },
  }
}

export const CONTROLE: ControleDeVideogame = lerControle(objeto(bruto as Record<string, unknown>, 'controle'))
export const LUZ_DA_SALA: LuzDaSala = lerLuz(objeto(bruto as Record<string, unknown>, 'luz'))
if (!(COMO_ANDAR.campo_minimo <= COMO_ANDAR.campo && COMO_ANDAR.campo <= COMO_ANDAR.campo_maximo && COMO_ANDAR.campo_maximo < 180)) {
  throw new Error('conteudo/sala-em-3d.json: "campo" deveria ficar entre "campo_minimo" e "campo_maximo", e "campo_maximo" abaixo de 180.')
}

/** Uma tela na sala: os quatro cantos (embaixo à esquerda, embaixo à direita, em cima à direita, em cima à esquerda,
    como quem a olha de dentro, e o piso como quem o olha de cima, com a parede A no alto) e o mesmo canto na fita, em
    fração da imagem, com a altura contada de baixo para cima. */
export interface TelaEm3D {
  tela: NomeDaTela
  cantos: [Ponto, Ponto, Ponto, Ponto]
  naFita: [[number, number], [number, number], [number, number], [number, number]]
}

/** O meio da base de cada parede e o lado que fica à direita de quem a olha de dentro (o de `vista360.ts`). */
const PAREDES_EM_3D: Record<NomeDaParede, { meio: (sala: Sala) => [number, number]; direita: [number, number] }> = {
  A: { meio: (sala) => [sala.largura / 2, 0], direita: [0, -1] },
  B: { meio: (sala) => [0, -sala.comprimento / 2], direita: [-1, 0] },
  C: { meio: (sala) => [-sala.largura / 2, 0], direita: [0, 1] },
  D: { meio: (sala) => [0, sala.comprimento / 2], direita: [1, 0] },
}

function naFita(sala: Sala, tela: NomeDaTela, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita): TelaEm3D['naFita'] {
  const lugar = lugarNaFita(sala, tela, ordem, pisoNaFita)
  const [esquerda, direita] = [lugar.x, lugar.x + lugar.largura]
  const [baixo, alto] = [1 - lugar.y - lugar.altura, 1 - lugar.y]
  return [[esquerda, baixo], [direita, baixo], [direita, alto], [esquerda, alto]]
}

function parede(sala: Sala, nome: NomeDaParede, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita): TelaEm3D {
  const { meio, direita } = PAREDES_EM_3D[nome]
  const [cx, cy] = meio(sala)
  const metade = larguraDaParede(sala, nome) / 2
  const [ex, ey] = [cx - direita[0] * metade, cy - direita[1] * metade]
  const [dx, dy] = [cx + direita[0] * metade, cy + direita[1] * metade]
  return {
    tela: nome,
    cantos: [[ex, ey, 0], [dx, dy, 0], [dx, dy, sala.altura], [ex, ey, sala.altura]],
    naFita: naFita(sala, nome, ordem, pisoNaFita),
  }
}

/* O piso fica na fita colado embaixo da parede A, alinhado com ela (ou no meio da fita antiga): a borda de cima dele
   encosta na base das paredes, e a esquerda dele é o lado da D. */
function piso(sala: Sala, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita): TelaEm3D {
  const [mx, my] = [sala.largura / 2, sala.comprimento / 2]
  return {
    tela: 'piso',
    cantos: [[-mx, my, 0], [-mx, -my, 0], [mx, -my, 0], [mx, my, 0]],
    naFita: naFita(sala, 'piso', ordem, pisoNaFita),
  }
}

/** As telas recortadas de uma fita com as paredes na `ordem` dada (`ordemDaFita`) e o piso no lugar dado. */
export function telasEm3D(sala: Sala, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita): TelaEm3D[] {
  return [...PAREDES.map((nome) => parede(sala, nome, ordem, pisoNaFita)), piso(sala, ordem, pisoNaFita)]
}

/** Até onde o olho anda em x e em y, a partir do centro, sem chegar mais perto de uma parede que a margem. */
export function limiteDoOlho(sala: Sala, margem: number): [number, number] {
  return [Math.max(0, sala.largura / 2 - margem), Math.max(0, sala.comprimento / 2 - margem)]
}

/** A parede para onde o olhar aponta, pelo rumo no chão (radianos, anti-horário a partir de +x) e pela posição do olho. */
export function paredeOlhada(sala: Sala, x: number, y: number, rumo: number): NomeDaParede {
  const [dx, dy] = [Math.cos(rumo), Math.sin(rumo)]
  const ate = (limite: number, posicao: number, passo: number): number => (passo === 0 ? Infinity : (Math.sign(passo) * limite - posicao) / passo)
  const emX = ate(sala.largura / 2, x, dx)
  const emY = ate(sala.comprimento / 2, y, dy)
  if (emX <= emY) return dx > 0 ? 'A' : 'C'
  return dy > 0 ? 'D' : 'B'
}

/** Uma cor em luz linear, de 0 a 1 por canal. */
export type Luz = [number, number, number]

function linear(canal: number): number {
  return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
}

/** A luz média de cada tela, a partir dos pixels RGBA de uma cópia pequena da fita (`largura` × `altura`), em luz linear:
    é o quanto cada tela clareia a sala. */
export function luzDasTelas(pixels: ArrayLike<number>, largura: number, altura: number, sala: Sala, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita): Record<NomeDaTela, Luz> {
  const media = (tela: NomeDaTela): Luz => {
    const lugar = lugarNaFita(sala, tela, ordem, pisoNaFita)
    const [x0, x1] = [Math.floor(lugar.x * largura), Math.max(Math.floor(lugar.x * largura) + 1, Math.round((lugar.x + lugar.largura) * largura))]
    const [y0, y1] = [Math.floor(lugar.y * altura), Math.max(Math.floor(lugar.y * altura) + 1, Math.round((lugar.y + lugar.altura) * altura))]
    let [r, g, b] = [0, 0, 0]
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * largura + x) * 4
        r += linear((pixels[i] ?? 0) / 255)
        g += linear((pixels[i + 1] ?? 0) / 255)
        b += linear((pixels[i + 2] ?? 0) / 255)
      }
    }
    const n = (x1 - x0) * (y1 - y0)
    return [r / n, g / n, b / n]
  }
  return { A: media('A'), B: media('B'), C: media('C'), D: media('D'), piso: media('piso') }
}

/** A grade de pontos do teto, de canto a canto, linha por linha: `colunas` pontos na largura e `linhas` no comprimento. */
export interface GradeDoTeto { pontos: Ponto[]; colunas: number; linhas: number }

/** A altura do forro: o alto das telas mais a faixa escura acima delas. */
export function alturaDoForro(sala: Sala, luz: LuzDaSala): number {
  return sala.altura + luz.acima_das_telas.altura
}

export function gradeDoTeto(sala: Sala, porMetro: number, altura: number): GradeDoTeto {
  const colunas = Math.max(2, Math.ceil(sala.largura * porMetro) + 1)
  const linhas = Math.max(2, Math.ceil(sala.comprimento * porMetro) + 1)
  const pontos: Ponto[] = []
  for (let j = 0; j < linhas; j++) {
    for (let i = 0; i < colunas; i++) {
      pontos.push([(i / (colunas - 1) - 0.5) * sala.largura, (j / (linhas - 1) - 0.5) * sala.comprimento, altura])
    }
  }
  return { pontos, colunas, linhas }
}

/** Que parte da luz que deixa um ponto do teto, virado para baixo, vem de um retângulo da sala (o fator de forma, pela
    soma nas arestas do retângulo). */
function fatorDeForma(ponto: Ponto, cantos: Ponto[]): number {
  const relativos = cantos.map(([x, y, z]) => [x - ponto[0], y - ponto[1], z - ponto[2]] as Ponto)
  let soma = 0
  relativos.forEach((a, i) => {
    const b = relativos[(i + 1) % relativos.length]!
    const cruz: Ponto = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const tamanho = Math.hypot(...cruz)
    if (tamanho === 0) return
    const angulo = Math.atan2(tamanho, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])
    soma += angulo * -cruz[2] / tamanho
  })
  return Math.abs(soma) / (2 * Math.PI)
}

/** Um pedaço de parede, de `de` a `ate` (frações da largura, da esquerda para a direita de quem a olha de dentro),
    de cima a baixo, pelos seus cantos. */
export interface PedacoDaParede { parede: NomeDaParede; de: number; ate: number; cantos: Ponto[] }

/** Cada parede em `porParede` pedaços lado a lado, na ordem das `PAREDES`. */
export function pedacosDasParedes(sala: Sala, porParede: number): PedacoDaParede[] {
  return PAREDES.flatMap((nome) => {
    const { meio, direita } = PAREDES_EM_3D[nome]
    const [cx, cy] = meio(sala)
    const largura = larguraDaParede(sala, nome)
    const noChao = (u: number): [number, number] => [cx + direita[0] * (u - 0.5) * largura, cy + direita[1] * (u - 0.5) * largura]
    return Array.from({ length: porParede }, (_, k) => {
      const [de, ate] = [k / porParede, (k + 1) / porParede]
      const [[ex, ey], [dx, dy]] = [noChao(de), noChao(ate)]
      return { parede: nome, de, ate, cantos: [[ex, ey, 0], [dx, dy, 0], [dx, dy, sala.altura], [ex, ey, sala.altura]] }
    })
  })
}

/** A luz média de cada pedaço de parede na fita, na ordem de `pedacosDasParedes`. */
export function luzDosPedacos(pixels: ArrayLike<number>, largura: number, altura: number, sala: Sala, ordem: readonly NomeDaParede[], pisoNaFita: PisoNaFita, pedacos: PedacoDaParede[]): Luz[] {
  return pedacos.map((pedaco) => {
    const lugar = lugarNaFita(sala, pedaco.parede, ordem, pisoNaFita)
    const x0 = Math.floor((lugar.x + pedaco.de * lugar.largura) * largura)
    const x1 = Math.max(x0 + 1, Math.round((lugar.x + pedaco.ate * lugar.largura) * largura))
    const y0 = Math.floor(lugar.y * altura)
    const y1 = Math.max(y0 + 1, Math.round((lugar.y + lugar.altura) * altura))
    let [r, g, b] = [0, 0, 0]
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * largura + x) * 4
        r += linear((pixels[i] ?? 0) / 255)
        g += linear((pixels[i + 1] ?? 0) / 255)
        b += linear((pixels[i + 2] ?? 0) / 255)
      }
    }
    const n = (x1 - x0) * (y1 - y0)
    return [r / n, g / n, b / n]
  })
}

/** Quanto cada pedaço de parede e o piso iluminam um ponto do teto. */
export interface FatoresNoTeto { pedacos: number[]; piso: number }

/** Quanto cada pedaço de parede e o piso iluminam cada ponto do teto: o ponto, um pouco para dentro da sala, vê os
    pedaços perto dele grandes e os longe pequenos, e o piso de frente. Depende só da sala e da grade; a luz muda, isso não. */
export function fatoresDoTeto(sala: Sala, grade: GradeDoTeto, pedacos: PedacoDaParede[]): FatoresNoTeto[] {
  const [mx, my, dentro] = [sala.largura / 2, sala.comprimento / 2, 0.01]
  const cantosDoPiso: Ponto[] = [[-mx, -my, 0], [mx, -my, 0], [mx, my, 0], [-mx, my, 0]]
  return grade.pontos.map(([x, y, z]) => {
    const ponto: Ponto = [Math.max(-mx + dentro, Math.min(mx - dentro, x)), Math.max(-my + dentro, Math.min(my - dentro, y)), z]
    return { pedacos: pedacos.map((pedaco) => fatorDeForma(ponto, pedaco.cantos)), piso: fatorDeForma(ponto, cantosDoPiso) }
  })
}

/** A luz em cada ponto da grade do teto: a que chega de cada pedaço de parede e do piso, pelo fator de forma, com só
    `cor_no_teto` da cor (o resto vira cinza do mesmo brilho), vezes a tinta do forro (`acima_das_telas`). */
export function luzNoTeto(dosPedacos: Luz[], doPiso: Luz, fatores: FatoresNoTeto[], luz: LuzDaSala): Luz[] {
  const { cor: tinta, refletancia } = luz.acima_das_telas
  return fatores.map((fator) => {
    const canal = (c: 0 | 1 | 2): number => fator.pedacos.reduce((soma, f, k) => soma + f * (dosPedacos[k]?.[c] ?? 0), 0) + fator.piso * doPiso[c]
    const cor: Luz = [canal(0), canal(1), canal(2)]
    const cinza = 0.2126 * cor[0] + 0.7152 * cor[1] + 0.0722 * cor[2]
    const devolvida = (c: 0 | 1 | 2): number => (cinza + (cor[c] - cinza) * luz.cor_no_teto) * refletancia * tinta[c]
    return [devolvida(0), devolvida(1), devolvida(2)]
  })
}

/** Como os projetores cobrem uma tela, em coordenadas da própria tela (u do primeiro ao segundo canto, v do primeiro ao
    quarto): o tamanho em metros, quantos projetores há em u e em v (lado a lado ao longo do lado mais comprido) e
    quantos pixels de projetor cabem em u e em v (o lado comprido de cada projetor no lado comprido do pedaço dele). */
export interface ProjecaoNaTela { tamanho: [number, number]; divisao: [number, number]; pixels: [number, number] }

export function projecaoNaTela(tela: TelaEm3D, projetores: LuzDaSala['projetores']): ProjecaoNaTela {
  const [c0, c1, , c3] = tela.cantos
  const tamanho: [number, number] = [Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]), Math.hypot(c3[0] - c0[0], c3[1] - c0[1], c3[2] - c0[2])]
  const quantos = projetores.por_tela[tela.tela]
  const divisao: [number, number] = tamanho[0] >= tamanho[1] ? [quantos, 1] : [1, quantos]
  const [longo, curto] = [Math.max(...projetores.pixels), Math.min(...projetores.pixels)]
  const pedacoMaisLargoQueAlto = tamanho[0] / divisao[0] >= tamanho[1] / divisao[1]
  const pixels: [number, number] = pedacoMaisLargoQueAlto ? [divisao[0] * longo, divisao[1] * curto] : [divisao[0] * curto, divisao[1] * longo]
  return { tamanho, divisao, pixels }
}

/** Quanto a imagem de uma tela clareia na vista: a iluminância dela (o fluxo de um projetor dividido pela área que ele
    cobre, a da tela dividida pelos `por_tela` projetores dela) sobre a `referencia`. Com a referência na iluminância da
    tela mais clara, ela fica em 1 e as outras, na proporção da sala. */
export function brilhoDaTela(tela: TelaEm3D, projetores: LuzDaSala['projetores']): number {
  const { tamanho } = projecaoNaTela(tela, projetores)
  const area = (tamanho[0] * tamanho[1]) / projetores.por_tela[tela.tela]
  const lumens = tela.tela === 'piso' ? projetores.brilho.lumens_do_piso : projetores.brilho.lumens_das_paredes
  return lumens / area / projetores.brilho.referencia
}

/** A luz média da sala inteira, pesada pela área de cada tela. */
export function luminanciaDaSala(luzes: Record<NomeDaTela, Luz>, sala: Sala): number {
  const luminancia = ([r, g, b]: Luz): number => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const areas: [NomeDaTela, number][] = [
    ...PAREDES.map((nome): [NomeDaTela, number] => [nome, larguraDaParede(sala, nome) * sala.altura]),
    ['piso', sala.largura * sala.comprimento],
  ]
  const total = areas.reduce((soma, [, area]) => soma + area, 0)
  return areas.reduce((soma, [nome, area]) => soma + luminancia(luzes[nome]) * area, 0) / total
}

/** Um retângulo da fita, em fração da imagem, com a altura contada de cima para baixo (o de `lugarNaFita`). */
export interface RetanguloNaFita { x: number; y: number; largura: number; altura: number }

/** A luz média de cada retângulo da fita, a partir dos pixels RGBA de uma cópia pequena dela, em luz linear. */
export function luzDosRetangulos(pixels: ArrayLike<number>, largura: number, altura: number, retangulos: RetanguloNaFita[]): Luz[] {
  return retangulos.map((lugar) => {
    const x0 = Math.floor(lugar.x * largura)
    const x1 = Math.max(x0 + 1, Math.round((lugar.x + lugar.largura) * largura))
    const y0 = Math.floor(lugar.y * altura)
    const y1 = Math.max(y0 + 1, Math.round((lugar.y + lugar.altura) * altura))
    let [r, g, b] = [0, 0, 0]
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * largura + x) * 4
        r += linear((pixels[i] ?? 0) / 255)
        g += linear((pixels[i + 1] ?? 0) / 255)
        b += linear((pixels[i + 2] ?? 0) / 255)
      }
    }
    const n = (x1 - x0) * (y1 - y0)
    return [r / n, g / n, b / n]
  })
}

/** Para onde aponta a frente de um projetor, pelo rumo e pela inclinação. */
export function frenteDoProjetor(projetor: Projetor): Ponto {
  const [rumo, inclinacao] = [(projetor.rumo * Math.PI) / 180, (projetor.inclinacao * Math.PI) / 180]
  return [Math.cos(inclinacao) * Math.cos(rumo), Math.cos(inclinacao) * Math.sin(rumo), Math.sin(inclinacao)]
}

/** O meio da caixa de um projetor, que tem o alto em `z`: a caixa inclinada fica mais alta no meio do que deitada. */
export function meioDoProjetor(projetor: Projetor, forma: FormaDaPeca): Ponto {
  const [, altura, fundo] = forma.tamanho
  const inclinacao = (projetor.inclinacao * Math.PI) / 180
  const metadeDeAltura = (Math.abs(Math.sin(inclinacao)) * fundo + Math.abs(Math.cos(inclinacao)) * altura) / 2
  return [projetor.x, projetor.y, projetor.z - metadeDeAltura]
}

/** De onde sai a luz de um projetor: o meio da frente da caixa dele. */
export function lenteDoProjetor(projetor: Projetor, forma: FormaDaPeca): Ponto {
  const meio = meioDoProjetor(projetor, forma)
  const frente = frenteDoProjetor(projetor)
  const fundo = forma.tamanho[2]
  return [meio[0] + frente[0] * fundo / 2, meio[1] + frente[1] * fundo / 2, meio[2] + frente[2] * fundo / 2]
}

/** O que um projetor acende: a lente, os quatro cantos do retângulo da tela dele (na ordem dos cantos da tela), o mesmo
    retângulo na fita e os cinco planos do cone (as quatro faces e a tela), cada um como [nx, ny, nz, d], com a normal
    para fora: um ponto p fica dentro do cone quando n·p − d ≤ 0 nos cinco. */
export interface FeixeDoProjetor { tela: NomeDaTela; lente: Ponto; cantos: [Ponto, Ponto, Ponto, Ponto]; naFita: RetanguloNaFita; planos: [number, number, number, number][] }

function noRetangulo(tela: TelaEm3D, u: number, v: number): Ponto {
  const [c0, c1, , c3] = tela.cantos
  return [0, 1, 2].map((k) => c0[k]! + u * (c1[k]! - c0[k]!) + v * (c3[k]! - c0[k]!)) as Ponto
}

function planoPor(a: Ponto, b: Ponto, c: Ponto, dentro: Ponto): [number, number, number, number] {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  let n: Ponto = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
  const tamanho = Math.hypot(...n)
  if (tamanho === 0) throw new Error('conteudo/sala-em-3d.json: um projetor fica no plano da tela dele, e o feixe não tem volume.')
  n = [n[0] / tamanho, n[1] / tamanho, n[2] / tamanho]
  let d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2]
  if (n[0] * dentro[0] + n[1] * dentro[1] + n[2] * dentro[2] - d > 0) { n = [-n[0], -n[1], -n[2]]; d = -d }
  return [n[0], n[1], n[2], d]
}

/** O feixe de cada projetor de `equipamentos.projetores`, na ordem da lista. A tela de cada um se reparte em
    `por_tela` retângulos, como em `projecaoNaTela`, e cada projetor fica com o retângulo de meio mais perto dele no
    chão, a mesma regra que faz cada ponto da tela ser aceso pelo projetor dela mais perto. */
export function feixesDosProjetores(telas: TelaEm3D[], luz: LuzDaSala): FeixeDoProjetor[] {
  const { projetores, projetor: forma } = luz.equipamentos
  const usados = new Set<string>()
  return projetores.map((projetor) => {
    const tela = telas.find((t) => t.tela === projetor.tela)
    if (tela === undefined) throw new Error(`A sala não tem a tela ${projetor.tela}, que um projetor de conteudo/sala-em-3d.json ilumina.`)
    const { divisao } = projecaoNaTela(tela, luz.projetores)
    let melhor: { i: number; j: number; distancia: number } | null = null
    for (let i = 0; i < divisao[0]; i++) {
      for (let j = 0; j < divisao[1]; j++) {
        const [mx, my] = noRetangulo(tela, (i + 0.5) / divisao[0], (j + 0.5) / divisao[1])
        const distancia = Math.hypot(mx - projetor.x, my - projetor.y)
        if (melhor === null || distancia < melhor.distancia) melhor = { i, j, distancia }
      }
    }
    if (melhor === null) throw new Error(`conteudo/sala-em-3d.json: a tela ${projetor.tela} ficou sem projetor em "por_tela".`)
    const chave = `${projetor.tela}:${melhor.i}:${melhor.j}`
    if (usados.has(chave)) throw new Error(`conteudo/sala-em-3d.json: dois projetores da tela ${projetor.tela} ficaram com o mesmo pedaço dela; "por_tela" diz menos projetores que a lista "projetores", ou eles estão mal colocados.`)
    usados.add(chave)
    const [u0, u1, v0, v1] = [melhor.i / divisao[0], (melhor.i + 1) / divisao[0], melhor.j / divisao[1], (melhor.j + 1) / divisao[1]]
    const cantos: [Ponto, Ponto, Ponto, Ponto] = [noRetangulo(tela, u0, v0), noRetangulo(tela, u1, v0), noRetangulo(tela, u1, v1), noRetangulo(tela, u0, v1)]
    const lente = lenteDoProjetor(projetor, forma)
    const frente = frenteDoProjetor(projetor)
    const alvo = [0, 1, 2].map((k) => cantos.reduce((soma, c) => soma + c[k]!, 0) / 4 - lente[k]!)
    if (frente[0] * alvo[0]! + frente[1] * alvo[1]! + frente[2] * alvo[2]! <= 0) {
      throw new Error(`conteudo/sala-em-3d.json: o projetor da tela ${projetor.tela} em x ${projetor.x}, y ${projetor.y} está de costas para o pedaço de tela que ele acende; confira o "rumo" e a "inclinacao".`)
    }
    const meio: Ponto = [0, 1, 2].map((k) => (lente[k]! * 2 + cantos.reduce((soma, c) => soma + c[k]!, 0) / 4) / 3) as Ponto
    const planos = [0, 1, 2, 3].map((k) => planoPor(lente, cantos[k]!, cantos[(k + 1) % 4]!, meio))
    planos.push(planoPor(cantos[0], cantos[1], cantos[2], meio))
    const [[esquerda, baixo], [direita], , [, alto]] = tela.naFita
    const [l, r, b, a] = [esquerda + u0 * (direita - esquerda), esquerda + u1 * (direita - esquerda), baixo + v0 * (alto - baixo), baixo + v1 * (alto - baixo)]
    return { tela: projetor.tela, lente, cantos, naFita: { x: l, y: 1 - a, largura: r - l, altura: a - b }, planos }
  })
}

/** Quanto o olho, em `olho` e olhando na direção `olhar` (de tamanho 1), é ofuscado pela lente de um feixe: nada fora do
    cone (com uma borda de `borda` metros para dentro dele), e, dentro, mais quanto mais alinhado o olhar com a lente
    (de nada a `angulo` graus dela até tudo olhando direto) e quanto mais perto (com a queda do quadrado da distância,
    1 a `distancia` metros, até `aumento_maximo`). */
export function ofuscamentoDoFeixe(feixe: FeixeDoProjetor, olho: Ponto, olhar: Ponto, ofuscamento: Ofuscamento): number {
  const dentro = Math.min(...feixe.planos.map(([nx, ny, nz, d]) => d - (nx * olho[0] + ny * olho[1] + nz * olho[2])))
  if (dentro <= 0) return 0
  const ateALente: Ponto = [feixe.lente[0] - olho[0], feixe.lente[1] - olho[1], feixe.lente[2] - olho[2]]
  const distancia = Math.max(Math.hypot(...ateALente), 1e-3)
  const alinhamento = (olhar[0] * ateALente[0] + olhar[1] * ateALente[1] + olhar[2] * ateALente[2]) / distancia
  const limite = Math.cos((ofuscamento.angulo * Math.PI) / 180)
  if (alinhamento <= limite) return 0
  const quanto = ((alinhamento - limite) / (1 - limite)) ** 2
  const naBorda = Math.min(1, dentro / ofuscamento.borda)
  const aumento = Math.min((ofuscamento.distancia / distancia) ** 2, ofuscamento.aumento_maximo)
  return ofuscamento.forca * quanto * naBorda * aumento
}

function luminanciaDaCor([r, g, b]: Luz): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** O meio da face de baixo de cada luminária, rente ao forro, no referencial da sala. A luminária tem de caber no forro. */
export function luminariasNaSala(sala: Sala, luz: LuzDaSala): Ponto[] {
  const { luminarias, tamanho } = luz.luzes_do_teto
  const forro = alturaDoForro(sala, luz)
  return luminarias.map(({ x, y }) => {
    if (Math.abs(x) + tamanho / 2 > sala.largura / 2 || Math.abs(y) + tamanho / 2 > sala.comprimento / 2) {
      throw new Error(`conteudo/sala-em-3d.json: a luminária em x ${x}, y ${y} sai do forro, que vai até ${(sala.largura / 2).toFixed(2)} m em x e ${(sala.comprimento / 2).toFixed(2)} m em y.`)
    }
    return [x, y, forro]
  })
}

/** A intensidade de uma luminária para baixo, em candelas: com a luz caindo como o cosseno do ângulo com a vertical
    elevado ao `facho`, os lúmens se espalham por 2π / (facho + 1) esterradianos. */
function intensidadeParaBaixo(luzes: LuzesDoTeto): number {
  return luzes.lumens * (luzes.facho + 1) / (2 * Math.PI)
}

/** A cor de uma luminária na vista, a um metro dela, bem embaixo e de frente: a intensidade sobre a `referencia` da
    projeção, na cor dela com a luminância de 1 (assim os lúmens dizem o brilho e a cor, só o tom). */
export function luzDaLuminariaNaVista(luz: LuzDaSala): Luz {
  const { luzes_do_teto: luzes } = luz
  const k = intensidadeParaBaixo(luzes) / luz.projetores.brilho.referencia / luminanciaDaCor(luzes.cor)
  return [luzes.cor[0] * k, luzes.cor[1] * k, luzes.cor[2] * k]
}

/** O brilho da face acesa de uma luminária na vista, olhando de baixo: a intensidade dividida pela área da face (a
    luminância, em candelas por metro quadrado), vezes π sobre a `referencia`, a mesma conta que põe em 1 a tela branca
    acesa com a referência, até o `brilho_maximo_da_peca` no canal mais forte. */
export function brilhoDaLuminariaAcesa(luz: LuzDaSala): Luz {
  const { luzes_do_teto: luzes } = luz
  const area = luzes.forma === 'redonda' ? Math.PI * (luzes.tamanho / 2) ** 2 : luzes.tamanho ** 2
  const brilho = intensidadeParaBaixo(luzes) / area * Math.PI / luz.projetores.brilho.referencia / luminanciaDaCor(luzes.cor)
  const k = Math.min(brilho, luzes.brilho_maximo_da_peca / Math.max(...luzes.cor))
  return [luzes.cor[0] * k, luzes.cor[1] * k, luzes.cor[2] * k]
}

/** Quanto das luminárias chega a um ponto de face para a `normal`, sem sombra: a soma, em cada uma, do cosseno do ângulo
    com a vertical elevado ao `facho`, vezes o cosseno do ângulo com a face, sobre o quadrado da distância. Vezes
    `luzDaLuminariaNaVista`, dá a luz na vista. */
export function luzDasLuminariasNoPonto(ponto: Ponto, normal: Ponto, fontes: Ponto[], facho: number): number {
  return fontes.reduce((soma, fonte) => {
    const ate: Ponto = [fonte[0] - ponto[0], fonte[1] - ponto[1], fonte[2] - ponto[2]]
    const d2 = ate[0] ** 2 + ate[1] ** 2 + ate[2] ** 2
    if (d2 < 1e-8) return soma
    const d = Math.sqrt(d2)
    const naFace = (normal[0] * ate[0] + normal[1] * ate[1] + normal[2] * ate[2]) / d
    const paraBaixo = ate[2] / d
    if (naFace <= 0 || paraBaixo <= 0) return soma
    return soma + paraBaixo ** facho * naFace / d2
  }, 0)
}

/** A média de `luzDasLuminariasNoPonto` num retângulo da sala, pelos cantos (embaixo à esquerda, embaixo à direita, em
    cima à direita, em cima à esquerda, como em `TelaEm3D`), com a face virada para dentro da sala, numa grade de
    `pontos_por_metro`. É a luz que as luminárias acendem numa tela ou num pedaço de parede, para a luz que volta dela. */
export function luzDasLuminariasNoRetangulo(cantos: Ponto[], fontes: Ponto[], luzes: LuzesDoTeto): number {
  const [c0, c1, , c3] = cantos
  if (c0 === undefined || c1 === undefined || c3 === undefined) throw new Error('Um retângulo da sala veio sem os quatro cantos.')
  const u: Ponto = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]]
  const v: Ponto = [c3[0] - c0[0], c3[1] - c0[1], c3[2] - c0[2]]
  const cruz: Ponto = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const tamanho = Math.hypot(...cruz)
  const normal: Ponto = [cruz[0] / tamanho, cruz[1] / tamanho, cruz[2] / tamanho]
  const [nu, nv] = [Math.max(1, Math.ceil(Math.hypot(...u) * luzes.pontos_por_metro)), Math.max(1, Math.ceil(Math.hypot(...v) * luzes.pontos_por_metro))]
  let soma = 0
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const [a, b] = [(i + 0.5) / nu, (j + 0.5) / nv]
      const ponto: Ponto = [c0[0] + a * u[0] + b * v[0], c0[1] + a * u[1] + b * v[1], c0[2] + a * u[2] + b * v[2]]
      soma += luzDasLuminariasNoPonto(ponto, normal, fontes, luzes.facho)
    }
  }
  return soma / (nu * nv)
}
