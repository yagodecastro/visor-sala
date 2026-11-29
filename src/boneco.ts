/* A pessoa que anda pela vista Sala para dar a escala (tecla B): o corpo, montado em juntas a partir da altura dividida em
   cabeças, e o passo, com quadril, joelho, pé, ombro e cotovelo, que vai a zero quando ela para. Os valores estão no
   `boneco` de conteudo/sala-em-3d.json. O referencial é o do three.js com a frente da pessoa em +x e o lado em z. */
import * as THREE from 'three'
import { POSES_DAS_SURPRESAS, type Boneco, type Expressao, type GestoDaPausa, type ParteDaRoupa, type PoseDaSurpresa, type PoseDoBoneco, type BracoNaPose } from './salaEm3D'

export type MateriaisDoBoneco = Record<ParteDaRoupa, THREE.Material>

/** Uma junta que gira e, presa nela, a próxima junta do membro (o joelho, o cotovelo) e a ponta (o pé, a mão). */
interface Membro { junta: THREE.Group; meio: THREE.Group; ponta: THREE.Object3D }

export interface BonecoMontado {
  corpo: THREE.Group
  /** A coxa, a canela e do tornozelo à sola, em metros: com eles, o quadril fica na altura em que o pé de apoio toca o chão. */
  coxa: number
  canela: number
  sola: number
  /** As manchas escuras no chão sob cada pé e sob o corpo, que dizem onde ele pisa. */
  manchasDosPes: [THREE.Mesh, THREE.Mesh]
  manchaDoCorpo: THREE.Mesh
  quadril: THREE.Group
  tronco: THREE.Group
  /** A cabeça e o cabelo, girando no alto do pescoço. */
  cabeca: THREE.Group
  pescoco: THREE.Mesh
  /** O branco dos olhos e as pupilas, com o lugar de partida de cada pupila: elas andam dentro do olho, e os dois fecham ao piscar. */
  olhos: THREE.Mesh[]
  pupilas: { malha: THREE.Mesh; partida: THREE.Vector3 }[]
  /** As sobrancelhas e as duas metades da boca, com o lugar de partida e o lado (-1 à esquerda, 1 à direita). */
  sobrancelhas: { malha: THREE.Mesh; partida: THREE.Vector3; lado: number }[]
  boca: { malha: THREE.Mesh; partida: THREE.Vector3; lado: number }[]
  pernas: [Membro, Membro]
  bracos: [Membro, Membro]
}

/** Um segmento afinando de `raioDeCima` a `raioDeBaixo`, pendurado da junta, com uma bola na junta para a dobra não abrir. */
function segmento(raioDeCima: number, raioDeBaixo: number, comprimento: number, material: THREE.Material): THREE.Group {
  const junta = new THREE.Group()
  const osso = new THREE.Mesh(new THREE.CylinderGeometry(raioDeCima, raioDeBaixo, comprimento, 14), material)
  osso.position.y = -comprimento / 2
  const dobra = new THREE.Mesh(new THREE.SphereGeometry(raioDeCima, 14, 10), material)
  junta.add(osso, dobra)
  return junta
}

function membro(raios: [number, number, number], comprimentos: [number, number], materiais: [THREE.Material, THREE.Material], ponta: THREE.Object3D): Membro {
  const junta = segmento(raios[0], raios[1], comprimentos[0], materiais[0])
  const meio = segmento(raios[1], raios[2], comprimentos[1], materiais[1])
  meio.position.y = -comprimentos[0]
  ponta.position.y += -comprimentos[1]
  meio.add(ponta)
  junta.add(meio)
  return { junta, meio, ponta }
}

function bola(raio: number, escala: [number, number, number], material: THREE.Material): THREE.Mesh {
  const malha = new THREE.Mesh(new THREE.SphereGeometry(raio, 18, 14), material)
  malha.scale.set(...escala)
  return malha
}

/** Uma mancha redonda e esfumada no chão, preta no meio e sumindo para a borda. */
function mancha(raio: [number, number], textura: THREE.Texture): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ map: textura, color: 0x000000, transparent: true, depthWrite: false })
  const malha = new THREE.Mesh(new THREE.PlaneGeometry(2 * raio[0], 2 * raio[1]), material)
  malha.rotation.x = -Math.PI / 2
  malha.position.y = 0.002
  malha.renderOrder = 1
  return malha
}

function texturaDaMancha(): THREE.Texture {
  const tela = document.createElement('canvas')
  tela.width = tela.height = 64
  const pincel = tela.getContext('2d')
  if (pincel === null) throw new Error('Sem 2D no navegador para a sombra do boneco.')
  const degrade = pincel.createRadialGradient(32, 32, 0, 32, 32, 32)
  degrade.addColorStop(0, 'rgba(255,255,255,1)')
  degrade.addColorStop(1, 'rgba(255,255,255,0)')
  pincel.fillStyle = degrade
  pincel.fillRect(0, 0, 64, 64)
  const textura = new THREE.CanvasTexture(tela)
  return textura
}

/** Olhos com pupila, sobrancelhas, nariz e boca, na frente da cabeça (+x), em volta do centro dela. Cada parte fica na
    superfície da cabeça (de `forma`, como em montarBoneco), mais para fora (`saindo` > 0) ou para dentro, em alturas da
    cabeça. */
function face(c: number, centro: THREE.Vector3, forma: [number, number, number], materiais: MateriaisDoBoneco): { partes: THREE.Object3D[]; olhos: THREE.Mesh[]; pupilas: THREE.Mesh[]; sobrancelhas: { malha: THREE.Mesh; lado: number }[]; boca: { malha: THREE.Mesh; lado: number }[] } {
  const naFrente = (saindo: number, y: number, z: number, parte: THREE.Object3D): THREE.Object3D => {
    const dentro = 1 - (y / (0.5 * forma[1])) ** 2 - (z / (0.5 * forma[2])) ** 2
    const superficie = 0.5 * forma[0] * Math.sqrt(Math.max(0, dentro))
    parte.position.copy(centro).add(new THREE.Vector3((superficie + saindo) * c, y * c, z * c))
    return parte
  }
  const partes: THREE.Object3D[] = []
  const olhos: THREE.Mesh[] = []
  const pupilas: THREE.Mesh[] = []
  const sobrancelhas: { malha: THREE.Mesh; lado: number }[] = []
  const boca: { malha: THREE.Mesh; lado: number }[] = []
  for (const lado of [-1, 1]) {
    const olho = bola(0.07 * c, [0.6, 0.6, 1], materiais.olho)
    const pupila = bola(0.038 * c, [0.5, 0.85, 1], materiais.pupila)
    olhos.push(olho)
    pupilas.push(pupila)
    partes.push(naFrente(-0.03, 0.08, lado * 0.13, olho))
    partes.push(naFrente(0.008, 0.08, lado * 0.13, pupila))
    const sobrancelha = new THREE.Mesh(new THREE.BoxGeometry(0.04 * c, 0.035 * c, 0.14 * c), materiais.cabelo)
    sobrancelha.rotation.x = lado * 0.12
    partes.push(naFrente(0.01, 0.2, lado * 0.13, sobrancelha))
    sobrancelhas.push({ malha: sobrancelha, lado })
    /* A boca em duas metades, que giram nos cantos: para cima no sorriso, para baixo na desconfiança. */
    const metade = bola(0.055 * c, [0.25, 0.22, 1], materiais.boca)
    partes.push(naFrente(-0.01, -0.22, lado * 0.045, metade))
    boca.push({ malha: metade, lado })
  }
  const nariz = new THREE.Mesh(new THREE.ConeGeometry(0.06 * c, 0.16 * c, 10), materiais.pele)
  nariz.rotation.z = -Math.PI / 2 - 0.5
  partes.push(naFrente(0.03, -0.04, 0, nariz))
  return { partes, olhos, pupilas, sobrancelhas, boca }
}

export function montarBoneco(boneco: Boneco, materiais: MateriaisDoBoneco): BonecoMontado {
  const c = boneco.altura / boneco.cabecas
  const alturaDoQuadril = boneco.cabecas / 2 * c
  const alturaDoOmbro = boneco.altura - 1.5 * c
  const corpo = new THREE.Group()
  const quadril = new THREE.Group()
  quadril.position.y = alturaDoQuadril
  const bacia = bola(0.6 * c, [0.75, 0.6, 1.25], materiais.calca)
  bacia.position.y = 0.1 * c
  quadril.add(bacia)

  const pernas = [-1, 1].map((lado): Membro => {
    const pe = new THREE.Mesh(new THREE.CapsuleGeometry(0.17 * c, 0.6 * c, 4, 10), materiais.sapato)
    pe.rotation.z = Math.PI / 2
    pe.position.set(0.25 * c, -0.12 * c, 0)
    const perna = membro([0.33 * c, 0.22 * c, 0.15 * c], [1.85 * c, 1.7 * c], [materiais.calca, materiais.calca], pe)
    perna.junta.position.z = lado * 0.4 * c
    quadril.add(perna.junta)
    return perna
  }) as [Membro, Membro]

  const tronco = new THREE.Group()
  tronco.position.y = alturaDoQuadril
  const peito = new THREE.Mesh(new THREE.CapsuleGeometry(0.55 * c, 1.3 * c, 6, 16), materiais.camisa)
  peito.scale.set(0.72, 1, 1.55)
  peito.position.y = 1.35 * c
  const pescoco = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * c, 0.22 * c, 0.3 * c, 12), materiais.pele)
  pescoco.position.y = alturaDoOmbro - alturaDoQuadril + 0.3 * c
  const cabeca = new THREE.Group()
  cabeca.position.y = alturaDoOmbro - alturaDoQuadril + 0.45 * c
  /* A cabeça e o cabelo com mais faces que as outras bolas: a linha do cabelo é onde as duas se cruzam. */
  const rosto = new THREE.Mesh(new THREE.SphereGeometry(0.5 * c, 40, 30), materiais.pele)
  /* Fundo, altura e largura da cabeça, em alturas da cabeça: a largura é bem menor que o fundo, como numa cabeça de verdade. */
  const forma: [number, number, number] = [0.86, 1.02, 0.7]
  rosto.scale.set(...forma)
  rosto.position.y = boneco.altura - alturaDoQuadril - 0.56 * c - cabeca.position.y
  /* O cabelo é a forma da cabeça, um pouco maior, puxada para trás e para cima: o rosto sai dela na frente, e ela cobre o
     alto e a nuca. */
  const cabelo = new THREE.Mesh(new THREE.SphereGeometry(0.5 * c, 40, 30), materiais.cabelo)
  cabelo.scale.set(forma[0] * 1.03, forma[1] * 1.02, forma[2] * 1.08)
  cabelo.position.copy(rosto.position).add(new THREE.Vector3(-0.06 * c, 0.13 * c, 0))
  const partesDaFace = face(c, rosto.position, forma, materiais)
  cabeca.add(rosto, cabelo, ...partesDaFace.partes)
  tronco.add(peito, pescoco, cabeca)

  const bracos = [-1, 1].map((lado): Membro => {
    const mao = bola(0.15 * c, [0.7, 1.2, 0.55], materiais.pele)
    mao.position.y = -0.12 * c
    const braco = membro([0.2 * c, 0.15 * c, 0.12 * c], [1.4 * c, 1.25 * c], [materiais.camisa, materiais.pele], mao)
    braco.junta.position.set(0, alturaDoOmbro - alturaDoQuadril - 0.1 * c, lado * 0.95 * c)
    braco.junta.rotation.x = -lado * 0.09
    tronco.add(braco.junta)
    return braco
  }) as [Membro, Membro]

  const textura = texturaDaMancha()
  const { tamanho } = boneco.sombra_de_contato
  const manchasDosPes = [mancha([0.9 * c * tamanho, 0.45 * c * tamanho], textura), mancha([0.9 * c * tamanho, 0.45 * c * tamanho], textura)] as [THREE.Mesh, THREE.Mesh]
  const manchaDoCorpo = mancha([1.6 * c * tamanho, 1.6 * c * tamanho], textura)
  corpo.add(quadril, tronco, ...manchasDosPes, manchaDoCorpo)
  const { olhos, pupilas, sobrancelhas, boca } = partesDaFace
  const comPartida = ({ malha, lado }: { malha: THREE.Mesh; lado: number }): { malha: THREE.Mesh; partida: THREE.Vector3; lado: number } => ({ malha, partida: malha.position.clone(), lado })
  return { corpo, quadril, tronco, cabeca, pescoco, olhos, pupilas: pupilas.map((malha) => ({ malha, partida: malha.position.clone() })),
    sobrancelhas: sobrancelhas.map(comPartida), boca: boca.map(comPartida), pernas, bracos, coxa: 1.85 * c, canela: 1.7 * c, sola: 0.29 * c, manchasDosPes, manchaDoCorpo }
}

/** O que o corpo faz além de andar: para onde a cabeça olha (giro para o lado e inclinação para cima, em radianos) e
    quanto ele está em cada gesto da pausa, de 0 a 1, com `tempo` em segundos para o vaivém da mão ao coçar. */
export interface Gestos {
  olharDeLado: number
  olharParaCima: number
  pesos: Record<GestoDaPausa, number>
  tempo: number
  /** Para onde os olhos olham dentro da cabeça (radianos, como a cabeça) e quanto estão fechados, de 0 a 1. */
  olhosDeLado: number
  olhosParaCima: number
  piscar: number
  /** Quanto o rosto está em cada expressão, de 0 a 1. */
  expressao: Record<Expressao, number>
  /** Quanto o corpo está em cada pose das surpresas, de 0 a 1, e quantos metros ele está acima do chão num pulo. */
  poses: Record<PoseDaSurpresa, number>
  subida: number
}

interface PoseComPeso { pose: PoseDoBoneco; peso: number }

/** Leva um valor da caminhada à média das poses, pesada pelo peso de cada uma, na medida da soma dos pesos (até 1): duas
    poses trocando de lugar, com pesos que somam 1, dão a pose inteira, sem passar pela de pé. */
function misturar(base: number, poses: PoseComPeso[], valor: (pose: PoseDoBoneco) => number): number {
  const total = poses.reduce((soma, { peso }) => soma + peso, 0)
  if (total === 0) return base
  const media = poses.reduce((soma, { pose, peso }) => soma + peso * valor(pose), 0) / total
  return THREE.MathUtils.lerp(base, media, Math.min(1, total))
}

/** O balanço do vaivém de uma pose agora, em radianos, já na medida do peso dela. */
function vaivem(pose: PoseDoBoneco, peso: number, tempo: number): number {
  return peso * THREE.MathUtils.degToRad(pose.vaivem.graus) * Math.sin(2 * Math.PI * pose.vaivem.por_segundo * tempo)
}

/** Põe o corpo na pose do passo: `fase` em radianos (meio ciclo por passo) e `forca` de 0 (parado) a 1 (andando). */
export function posar(montado: BonecoMontado, boneco: Boneco, fase: number, forca: number, gestos: Gestos): void {
  const grau = THREE.MathUtils.degToRad
  /* Cada perna: o giro da coxa e do joelho, e onde fica o tornozelo em relação ao quadril (à frente e abaixo). */
  const poses = POSES_DAS_SURPRESAS.map((nome) => ({ pose: boneco.surpresas.poses[nome], peso: gestos.poses[nome] })).filter(({ peso }) => peso > 1e-3)
  const pes = montado.pernas.map((perna, i) => {
    const f = fase + Math.PI * i
    const coxaDoPasso = forca * grau(boneco.balanco) * Math.sin(f)
    const joelhoDoPasso = -forca * grau(boneco.joelho) * Math.max(0, Math.cos(f)) - forca * grau(boneco.joelho) * 0.15
    const coxa = misturar(coxaDoPasso, poses, (pose) => grau(pose.pernas[0]))
    const joelho = misturar(joelhoDoPasso, poses, (pose) => grau(pose.pernas[1]))
    perna.junta.rotation.z = coxa
    perna.meio.rotation.z = joelho
    perna.ponta.rotation.z = Math.PI / 2 - (coxa + joelho)
    const frente = montado.coxa * Math.sin(coxa) + montado.canela * Math.sin(coxa + joelho)
    const abaixo = montado.coxa * Math.cos(coxa) + montado.canela * Math.cos(coxa + joelho) + montado.sola
    return { frente, abaixo, lado: perna.junta.position.z }
  })
  /* O quadril fica na altura em que o pé mais esticado toca o chão: o corpo sobe e desce com o passo, sem flutuar. Uma
     pose sentada o leva à altura dela, e o pulo o sobe. */
  const pelosPes = Math.max(...pes.map((pe) => pe.abaixo))
  const alturaDoQuadril = misturar(pelosPes, poses, (pose) => pose.altura_do_quadril ?? pelosPes) + gestos.subida
  montado.bracos.forEach((braco, i) => {
    const f = fase + Math.PI * i
    const solto = -forca * grau(boneco.bracos) * Math.sin(f)
    const cotovelo = grau(12) + forca * grau(boneco.bracos) * 0.6 * Math.max(0, -Math.sin(f))
    /* A mão direita sobe à cabeça: o braço para a frente, para cima e para fora, o cotovelo dobrado e mexendo. */
    const lado = i === 1 ? 1 : -1
    let [frente, paraFora, dobra] = [solto, 0.09, cotovelo]
    let torcao = 0
    /* Cada gesto leva o braço a uma pose (para a frente, para fora e a dobra do cotovelo, em graus), na medida do peso dele. */
    const ir = (peso: number, poseFrente: number, poseFora: number, poseDobra: number): void => {
      frente = THREE.MathUtils.lerp(frente, grau(poseFrente), peso)
      paraFora = THREE.MathUtils.lerp(paraFora, grau(poseFora), peso)
      dobra = THREE.MathUtils.lerp(dobra, grau(poseDobra), peso)
    }
    /* A mão direita sobe à cabeça e mexe; o pulso esquerdo vem à frente do peito; os dois braços sobem no espreguiçar. */
    if (i === 1) ir(gestos.pesos.cocar, 150, 35, 125 + 10 * Math.sin(gestos.tempo * 13))
    if (i === 0) ir(gestos.pesos.relogio, 50, -28, 105)
    ir(gestos.pesos.espreguicar, 165, 15, 20)
    /* As poses das surpresas, e o vaivém delas: o braço direito acenando para os lados, os dois antebraços batendo palmas. */
    const naPose = (pose: PoseDoBoneco): BracoNaPose => (i === 1 ? pose.braco_direito : pose.braco_esquerdo)
    frente = misturar(frente, poses, (pose) => grau(naPose(pose)[0]))
    paraFora = misturar(paraFora, poses, (pose) => grau(naPose(pose)[1]))
    dobra = misturar(dobra, poses, (pose) => grau(naPose(pose)[2]))
    torcao = misturar(torcao, poses, (pose) => grau(naPose(pose)[3]))
    for (const { pose, peso } of poses) {
      if (pose.vaivem.onde === 'braco_direito' && i === 1) paraFora += vaivem(pose, peso, gestos.tempo)
      if (pose.vaivem.onde === 'maos') torcao += vaivem(pose, peso, gestos.tempo)
    }
    braco.junta.rotation.z = frente
    braco.junta.rotation.y = lado * torcao
    braco.junta.rotation.x = -lado * paraFora
    braco.meio.rotation.z = dobra
  })
  const c = boneco.altura / boneco.cabecas
  for (const { malha, partida } of montado.pupilas) {
    malha.position.set(partida.x, partida.y + Math.sin(gestos.olhosParaCima) * 0.025 * c, partida.z - Math.sin(gestos.olhosDeLado) * 0.035 * c)
    malha.scale.y = 0.85 * (1 - 0.9 * gestos.piscar)
  }
  const { sorriso, surpresa, desconfiado } = gestos.expressao
  /* O sorriso aperta os olhos e a surpresa os abre; as sobrancelhas sobem na surpresa e descem e se juntam na
     desconfiança; a boca sobe nos cantos no sorriso, desce na desconfiança e se abre na surpresa. */
  const abertura = 1 - 0.3 * sorriso + 0.35 * surpresa - 0.2 * desconfiado
  for (const olho of montado.olhos) olho.scale.y = 0.6 * abertura * (1 - 0.9 * gestos.piscar)
  for (const { malha, partida, lado } of montado.sobrancelhas) {
    malha.position.set(partida.x + 0.02 * surpresa * c, partida.y + (0.035 * surpresa - 0.03 * desconfiado + 0.01 * sorriso) * c, partida.z - lado * 0.015 * desconfiado * c)
    malha.rotation.x = lado * (0.12 + 0.1 * surpresa - 0.4 * desconfiado)
  }
  for (const { malha, partida, lado } of montado.boca) {
    malha.position.set(partida.x + 0.012 * (sorriso + desconfiado) * c, partida.y + (0.012 * sorriso - 0.02 * surpresa) * c, partida.z * (1 + 0.25 * sorriso - 0.35 * surpresa))
    malha.rotation.x = -lado * (0.45 * sorriso - 0.3 * desconfiado)
    malha.scale.y = 0.22 * (1 + 2.5 * surpresa)
  }
  const { cocar, relogio, espreguicar } = gestos.pesos
  /* Nas poses, a cabeça inclina para cima ou para baixo, balança para os lados no não e sobe e desce com a respiração. */
  let [cabecaDeLado, cabecaParaCima, troncoParaFrente] = [0, 0, 0]
  for (const { pose, peso } of poses) {
    cabecaParaCima += peso * grau(pose.cabeca)
    troncoParaFrente += peso * grau(pose.tronco)
    if (pose.vaivem.onde === 'cabeca') cabecaDeLado += vaivem(pose, peso, gestos.tempo)
    if (pose.vaivem.onde === 'respiracao') {
      cabecaParaCima += vaivem(pose, peso, gestos.tempo)
      troncoParaFrente -= vaivem(pose, peso, gestos.tempo)
    }
  }
  montado.cabeca.rotation.set(
    -cocar * grau(12),
    gestos.olharDeLado * (1 - relogio) + relogio * grau(22) + cabecaDeLado,
    gestos.olharParaCima * (1 - relogio) - cocar * grau(8) - relogio * grau(32) + espreguicar * grau(18) + cabecaParaCima,
  )
  montado.quadril.position.y = alturaDoQuadril
  montado.tronco.position.y = alturaDoQuadril
  pes.forEach((pe, i) => {
    const manchaDoPe = montado.manchasDosPes[i]
    if (manchaDoPe === undefined) return
    const noAr = alturaDoQuadril - pe.abaixo
    manchaDoPe.position.set(pe.frente + 0.25 * montado.sola, 0.002, pe.lado)
    ;(manchaDoPe.material as THREE.MeshBasicMaterial).opacity = boneco.sombra_de_contato.forca * THREE.MathUtils.clamp(1 - noAr / 0.12, 0, 1)
  })
  ;(montado.manchaDoCorpo.material as THREE.MeshBasicMaterial).opacity = boneco.sombra_de_contato.forca * 0.6
  montado.quadril.rotation.y = forca * 0.14 * Math.sin(fase)
  montado.tronco.rotation.y = -forca * 0.1 * Math.sin(fase)
  montado.tronco.rotation.z = -forca * 0.05 + espreguicar * 0.1 - troncoParaFrente
  montado.tronco.rotation.x = forca * 0.03 * Math.sin(fase)
}
