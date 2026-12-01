<script lang="ts">
import { COMO_ANDAR } from '../salaEm3D'

/** Onde o olho está, para onde olha e com que abertura, no referencial da sala: vale de um quadro para o outro e fica
    guardado no navegador. `rumo` é anti-horário a partir da parede A, e `inclinacao` cresce para cima, os dois em
    radianos; `campo` é a abertura vertical, em graus. */
interface Olho { x: number; y: number; rumo: number; inclinacao: number; campo: number }

let olhoLidoDaChave: string | null = null
const olho: Olho = { x: 0, y: 0, rumo: 0, inclinacao: 0, campo: COMO_ANDAR.campo }

function garantirOlhoLido(chave: string, rumoInicial: number = 0): void {
  if (olhoLidoDaChave === chave) return
  olhoLidoDaChave = chave
  const partida: Olho = { x: 0, y: 0, rumo: rumoInicial, inclinacao: 0, campo: COMO_ANDAR.campo }
  const bruto = localStorage.getItem(chave)
  if (bruto === null) {
    Object.assign(olho, partida)
    return
  }
  const lido: unknown = JSON.parse(bruto)
  const campos = (typeof lido === 'object' && lido !== null ? lido : {}) as Record<string, unknown>
  const chaves = Object.keys(partida) as (keyof Olho)[]
  if (chaves.every((c) => typeof campos[c] === 'number' && Number.isFinite(campos[c]))) {
    Object.assign(olho, Object.fromEntries(chaves.map((c) => [c, campos[c]])))
    return
  }
  console.warn(`O olho guardado em "${chave}" não tem ${chaves.join(', ')} como números; a sala abre do centro.`)
  Object.assign(olho, partida)
}

let guardadoEm = 0

/** Guarda o olho no navegador, no máximo duas vezes por segundo enquanto ele se move. */
function guardarOlho(chave: string, agora: number = Infinity): void {
  if (agora - guardadoEm < 500) return
  guardadoEm = Number.isFinite(agora) ? agora : performance.now()
  localStorage.setItem(chave, JSON.stringify(olho))
}

/** Se a vista gira pelo giroscópio: vale de um quadro para o outro, mas não volta ao atualizar a página, porque no
    iPhone o giroscópio só liga com um toque. */
let comOGiroscopio = false

/** Onde o Luiz está e o que faz, guardado ao sair de um quadro: a sala do quadro seguinte o continua de onde parou. */
const doLuiz: { guardado: { caminhada: object; gestos: object } | null } = { guardado: null }
</script>

<script setup lang="ts">
/* A vista Sala: a sala em 3D, com as quatro paredes e o piso recortados da fita do render, para andar dentro dela como
   o público anda. A imagem é a mesma em qualquer lugar da sala (a câmera do render desenha tudo do olho no centro);
   o que muda ao andar é como cada parede aparece, de viés ou mais perto.

   A sala é desenhada como uma sala escura iluminada pela projeção: o preto projetado não é preto puro (o nível do preto
   do projetor), o teto recebe a luz que volta das paredes e do piso, medida na fita a cada momento, cada tela recebe a
   luz das vizinhas, as frestas da porta escurecem a projeção e as partes claras ganham um brilho em volta. A imagem tem
   as marcas dos projetores: mais escura, menos nítida e com as cores um pouco separadas nos cantos de cada um, a faixa de junção entre dois da mesma tela e os pixels
   de perto, e cada projetor tem no ar um feixe fraco até a tela dele, que ofusca quem olha para a lente de dentro dele. Quem anda faz sombra no piso, pela luz dos projetores do teto, e recebe no corpo a imagem do projetor
   em cujo caminho está; a vista se acostuma aos poucos quando a sala
   escurece ou clareia. O passo tem inércia e a cabeça sobe e desce ao andar. Os valores estão em
   `conteudo/sala-em-3d.json`.

   No computador, W A S D andam, Q e E giram, Enter pula, C agacha enquanto apertado, Shift corre, B mostra o Luiz, uma pessoa
   andando pela sala, e U acende as luzes do teto, sempre que a sala
   está na página; os atalhos da página usam outras letras. Arrastar gira a
   vista; clicar em "Mira" prende o cursor, o mouse olha em volta, as setas também andam e Esc devolve o cursor. Com a mira,
   só as setas deixam de ser atalhos da página. Na tela de
   toque, o dedo que começa na faixa da esquerda (`alavanca_de_toque`) anda, como uma alavanca que aparece sob ele, e o que
   começa no resto gira a vista.
   O zoom muda a abertura da vista: pelos botões − e +, pela pinça no trackpad ou, na tela de toque, por dois dedos
   fora da alavanca. No celular, o botão do giroscópio faz a vista seguir o aparelho; arrastar continua girando para os
   lados. Para onde se olha, o lugar e o zoom ficam guardados no navegador.

   Nos óculos de realidade virtual (botão Entrar em RV, só quando o navegador a abre), quem vê fica no centro da sala, na
   altura do olho dela, olha com a cabeça e anda com o corpo e com a alavanca do controle (`rv` no JSON). O vídeo segue
   tocando, com o som. Os passos depois da cena (o feixe, o ofuscamento e o brilho) saem nos dois olhos, ou dão lugar a
   peças mais leves, desenhadas junto com a sala (o feixe como cone e o halo das lentes), como pede `rv` no JSON; sem
   nenhum passo, a vista sai direto nos óculos.

   Um controle de videogame (`controle` no JSON) anda, olha, faz o zoom e aperta os mesmos botões das teclas, no
   computador, no celular e no RV; com ele ligado, a legenda mostra os nomes dos botões.

   A tela cheia cobre a janela (e pede ao navegador a tela inteira, onde ele deixa); o que a página põe em `tela-cheia`
   aparece por cima da vista só nela.

   Com `video`, `fita` é o vídeo da fita da prévia, e não a imagem: as paredes e o piso tocam o vídeo, com o som dele
   (quando tem), o botão de tocar (Espaço), o do som (M) e a barra do tempo embaixo. Com `inicio`, o vídeo vai a esse segundo ao abrir e a cada troca, e avisa o segundo
   em que está enquanto toca (`tempo`), como `VideoDaPrevia`. */
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CHAVE_DO_RODAPE, LUGAR_DOS_BOTOES } from '../rodape'
import * as THREE from 'three'
import { useFonteDoVideo } from '../composables/useFonteDoVideo'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type { NomeDaParede, Sala } from '../tipos'
import { PAREDES, type NomeDaTela, type PisoNaFita } from '../sala'
import { galeriasAbertas, salaAndando, teclasDaSala } from '../estado'
import { ACOES_DO_CONTROLE, ACOES_NO_RV, CONTROLE, type AcaoDoControle, EXPRESSOES, GESTOS_DA_PAUSA, LUZ_DA_SALA, OCULOS_NO_CELULAR, RV, POSES_DAS_SURPRESAS, type PoseDaSurpresa, type PuloDoBoneco, type Expressao, PARTES_DA_ROUPA, type GestoDaPausa, type ParteDaRoupa, type TelaEm3D, type FormaDaPeca, type Luz, type FeixeDoProjetor, type Projetor, alturaDoForro, brilhoDaTela, lenteDoProjetor, meioDoProjetor, fatoresDoTeto, feixesDosProjetores, luzDosRetangulos, ofuscamentoDoFeixe, gradeDoTeto, limiteDoOlho, luzDosPedacos, pedacosDasParedes, type FatoresNoTeto, type PedacoDaParede, luminanciaDaSala, luzDasTelas, luzNoTeto, brilhoDaLuminariaAcesa, luminariasNaSala, luzDaLuminariaNaVista, luzDasLuminariasNoRetangulo, paredeOlhada, projecaoNaTela, telasEm3D } from '../salaEm3D'
import { montarBoneco, posar, type BonecoMontado } from '../boneco'
import { acertarOsOlhos, montarOsOlhos } from '../oculosNoCelular'
import { alturaDoPulo, anguloAte, cantoMaisLonge, meioDaParede, procurarClarao, type MemoriaDoBrilho } from '../surpresasDoLuiz'
import { segmentosDaPorta, segmentosDasArestas, type Ponto } from '../vista360'

/* `ordem` é a ordem das paredes na fita (`ordemDaFita`), e `piso`, onde o piso fica nela. */
/* Com `fluxo`, o vídeo vem montado ao vivo (a fita do Testador, de um arquivo por tela) e não de `fita`: toca sozinho,
   sem os controles de tempo, que ficam com quem o monta. Com `teclasNoRodape`, a legenda das teclas vai para o rodapé do
   site, fora da tela cheia, em vez de ficar sobre a vista, com o botão do Luiz. O vídeo ao vivo nunca para sozinho: quem o
   monta diz com `fluxoParado` quando os vídeos de origem estão pausados. */
const props = defineProps<{
  fita: string
  sala: Sala
  ordem: readonly NomeDaParede[]
  piso: PisoNaFita
  descricao: string
  linhas: boolean
  video?: boolean
  equirretangular?: boolean
  rumoInicial?: number
  luizDePartida?: boolean
  modoLeveDePartida?: boolean
  prefixoDoNavegador?: string
  inicio?: number
  fluxo?: MediaStream
  fluxoParado?: boolean
  teclasNoRodape?: boolean
}>()
const emit = defineEmits<{ tempo: [segundos: number] }>()

const prefixo = props.prefixoDoNavegador ?? 'visor-sala'
const chaveDoOlho = `${prefixo}:olho-da-sala`
garantirOlhoLido(chaveDoOlho, props.rumoInicial ?? 0)

const caixa = ref<HTMLDivElement | null>(null)
const erro = ref<string | null>(null)
const parede = ref<string>('A')
/** Se há mouse ou trackpad: o botão Mira só serve a eles. O dedo anda pela alavanca em qualquer aparelho. */
const comMouse = window.matchMedia('(any-pointer: fine)').matches

/** As teclas que andam, giram e pulam sempre que a sala está na página; com a mira, também as setas. */
const TECLAS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'KeyB', 'KeyU', 'KeyL', 'ShiftLeft', 'ShiftRight', 'Enter'])
const SETAS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
const LIMITE_DA_INCLINACAO = Math.PI / 2 - 0.01
const ALAVANCA = COMO_ANDAR.alavanca_de_toque

let renderizador: THREE.WebGLRenderer | null = null
let cena: THREE.Scene | null = null
let camera: THREE.PerspectiveCamera | null = null
let telas: THREE.Group | null = null
let linhas: THREE.LineSegments | null = null
let frestas: THREE.LineSegments | null = null
let teto: THREE.Mesh | null = null
/** Quanto cada tela ilumina cada ponto do teto, na ordem dos pontos da malha dele. */
let fatoresNoTeto: FatoresNoTeto[] = []
/** Os pedaços das paredes que iluminam o teto, cada um com a sua luz. */
let pedacosNoTeto: PedacoDaParede[] = []
/* Os passos depois da cena, na ordem: o feixe no ar, o ofuscamento e o brilho. O renderizador os roda sozinho, no
   computador e nos dois olhos do RV (`setEffects`), e depois aplica a exposição e as cores da tela. */
let passoDosFeixes: PassoDosFeixes | null = null
let passoDoOfuscamento: PassoDoOfuscamento | null = null
let brilho: UnrealBloomPass | null = null
let passoDaLente: PassoDaLente | null = null
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
/** Os projetores de cada tela: quem fica entre um deles e a tela faz sombra nela. Tela sem projetor fica sem sombra. */
const PROJETORES = LUZ_DA_SALA.equipamentos.projetores
const ORDEM_DAS_LUZES = ['A', 'B', 'C', 'D', 'piso'] as const
/** Quantos pedaços de parede iluminam as telas, como iluminam o teto. */
const PEDACOS = 4 * LUZ_DA_SALA.pedacos_por_parede

/* O que o sombreador das telas lê a cada quadro: a luz média de cada tela (A, B, C, D e piso, em luz linear), a metade
   da sala em x e em y, e o corpo de quem anda (x, y, o pé e o alto da cabeça, em metros). */
const uniformes = {
  luzes: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
  metade: { value: new THREE.Vector2() },
  corpo: { value: new THREE.Vector4() },
  /** O boneco (tecla B), como o corpo; com o alto em 0, ele não está na sala. */
  corpoDoBoneco: { value: new THREE.Vector4() },
  /** A lente de cada projetor (x, y, z) e a tela dele (0 a 4, na ordem de `ORDEM_DAS_LUZES`). */
  projetores: { value: PROJETORES.map((projetor) => new THREE.Vector4(...lenteDoProjetor(projetor, LUZ_DA_SALA.equipamentos.projetor), ORDEM_DAS_LUZES.indexOf(projetor.tela))) },
  altura: { value: 0 },
  /** Cada pedaço de parede: o meio dele no chão (x, y), a área e a parede (0 a 3, de A a D). */
  pedacos: { value: Array.from({ length: PEDACOS }, () => new THREE.Vector4()) },
  /** A luz de cada pedaço, na ordem de `pedacos`. */
  luzDosPedacos: { value: Array.from({ length: PEDACOS }, () => new THREE.Vector3()) },
  /** Se as luzes do teto estão acesas (1) ou apagadas (0), e o meio da face de baixo de cada luminária. */
  luzesDoTeto: { value: 0 },
  luminarias: { value: LUZ_DA_SALA.luzes_do_teto.luminarias.map(() => new THREE.Vector3()) },
  equirretangular: { value: 0 },
  olhoDaSala: { value: 0 },
  emModoLeve: { value: 0 },
}

/* A luz das luminárias do teto num ponto de face para `normal`, na vista: em cada uma, o cosseno do ângulo com a
   vertical elevado ao `facho`, vezes o da face, sobre o quadrado da distância, na cor e na força de
   `luzDaLuminariaNaVista`; os dois corpos dados (com o alto em 0, nenhum) fazem sombra, com a borda alargada pelo
   tamanho da luminária. Só é chamada com as luzes acesas. */
function luzDoTetoEmGlsl(): string {
  const luzes = LUZ_DA_SALA.luzes_do_teto
  const numero = (valor: number): string => valor.toFixed(6)
  const [r, g, b] = luzDaLuminariaNaVista(LUZ_DA_SALA)
  return `uniform float luzesDoTeto;
uniform vec3 luminarias[${luzes.luminarias.length}];
vec3 luzDoTeto(vec3 ponto, vec3 normal, vec4 corpoA, vec4 corpoB) {
  float soma = 0.0;
  for (int i = 0; i < ${luzes.luminarias.length}; i++) {
    vec3 ate = luminarias[i] - ponto;
    float d2 = max(dot(ate, ate), 1e-6);
    vec3 rumo = ate * inversesqrt(d2);
    float naFace = dot(normal, rumo);
    if (naFace <= 0.0 || rumo.z <= 0.0) continue;
    float luz = pow(rumo.z, ${numero(luzes.facho)}) * naFace / d2;
    if (corpoA.w > 0.0) luz *= naSombra(ponto, luminarias[i], corpoA, ${numero(luzes.tamanho)}, ${numero(luzes.sombra)});
    if (corpoB.w > 0.0) luz *= naSombra(ponto, luminarias[i], corpoB, ${numero(luzes.tamanho)}, ${numero(luzes.sombra)});
    soma += luz;
  }
  return vec3(${numero(r)}, ${numero(g)}, ${numero(b)}) * soma;
}`
}

/* Quanto da luz do projetor chega ao ponto com o corpo (x, y, o pé e o alto da cabeça) no caminho: a menor distância
   entre o raio do projetor ao ponto e o eixo do corpo, medida no corpo, contra a grossura dele naquela altura. A borda,
   centrada no contorno do corpo, soma a suavidade à penumbra da lente: medida no corpo, esta tem a largura da lente
   vezes a fração do caminho que falta do corpo até a tela. Vale para as telas e para a imagem nos corpos. */
function naSombraEmGlsl(): string {
  const { sombra } = LUZ_DA_SALA
  const numero = (valor: number): string => valor.toFixed(6)
  return `float naSombra(vec3 ponto, vec3 projetor, vec4 corpo, float lente, float forca) {
  vec3 raio = ponto - projetor;
  vec3 pe = vec3(corpo.xy, corpo.z);
  vec3 eixo = vec3(0.0, 0.0, corpo.w - corpo.z);
  vec3 r = projetor - pe;
  float a = dot(raio, raio), e = dot(eixo, eixo), f = dot(eixo, r), c = dot(raio, r), b = dot(raio, eixo);
  float d = a * e - b * b;
  float s = d > 1e-6 ? clamp((b * f - c * e) / d, 0.0, 1.0) : 0.0;
  float t = clamp((b * s + f) / e, 0.0, 1.0);
  s = clamp((b * t - c) / a, 0.0, 1.0);
  float distancia = length(projetor + raio * s - (pe + eixo * t));
  float grossura = mix(${numero(sombra.raio_nos_pes)}, ${numero(sombra.raio_no_tronco)}, sqrt(t));
  float borda = 0.5 * (${numero(sombra.suavidade)} + lente * (1.0 - s));
  return 1.0 - forca * (1.0 - smoothstep(grossura - borda, grossura + borda, distancia));
}`
}

/* As telas somam ao mapa da fita o nível do preto do projetor, as marcas dos projetores (a queda nas bordas, a junção,
   a diferença de cor entre um projetor e outro, a costura na borda da tela, a grade de pixels), a sombra de quem fica
   entre um projetor e a tela, o piso mais apagado visto de lado e a luz que chega das telas vizinhas. As contas ficam no referencial da sala (x para a A, y para a D, z para cima). */
material.onBeforeCompile = (sombreador) => {
  const { projetores, sombra, entre_telas: entreTelas } = LUZ_DA_SALA
  Object.assign(sombreador.uniforms, uniformes)
  sombreador.vertexShader = `attribute vec2 naTela;
attribute vec2 tamanhoDaTela;
attribute vec2 divisao;
attribute vec2 grade;
attribute float luzDaFace;
attribute float brilhoDaTela;
attribute vec2 fitaDaTela;
varying vec2 vFitaDaTela;
varying float vLuzDaFace;
varying float vBrilhoDaTela;
varying vec2 vNaTela;
varying vec2 vTamanho;
varying vec2 vDivisao;
varying vec2 vGrade;
varying vec3 vNaSala;
${sombreador.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
  vNaTela = naTela; vTamanho = tamanhoDaTela; vDivisao = divisao; vGrade = grade; vLuzDaFace = luzDaFace; vBrilhoDaTela = brilhoDaTela; vFitaDaTela = fitaDaTela;
  vec4 mundo = modelMatrix * vec4(transformed, 1.0);
  vNaSala = vec3(mundo.x, -mundo.z, mundo.y);`)
  const numero = (valor: number): string => valor.toFixed(6)
  sombreador.fragmentShader = `uniform vec3 luzes[5];
uniform vec2 metade;
uniform vec4 corpo;
uniform vec4 corpoDoBoneco;
uniform vec4 projetores[${Math.max(1, PROJETORES.length)}];
uniform float altura;
uniform float equirretangular;
uniform float olhoDaSala;
uniform float emModoLeve;
uniform vec4 pedacos[${PEDACOS}];
uniform vec3 luzDosPedacos[${PEDACOS}];
varying vec2 vNaTela;
varying vec2 vTamanho;
varying vec2 vDivisao;
varying vec2 vGrade;
varying vec3 vNaSala;
varying float vLuzDaFace;
varying float vBrilhoDaTela;
varying vec2 vFitaDaTela;

/* As leituras a mais da fita (desfoque e franja) ficam dentro de um \`if\`; sem as derivadas tiradas fora dele, a placa
   erra o nível de detalhe da imagem na divisa entre os pixels que entram e os que não entram, e risca uma linha. */
#ifdef DECODE_VIDEO_TEXTURE
#define daFita(uv) sRGBTransferEOTF(texture2D(map, uv))
#define daFitaPerto(uv, dx, dy) sRGBTransferEOTF(textureGrad(map, uv, dx, dy))
#else
#define daFita(uv) texture2D(map, uv)
#define daFitaPerto(uv, dx, dy) textureGrad(map, uv, dx, dy)
#endif

/* As linhas da grade de pixels em \`pixel\` (em pixels do projetor), com a borda alargada e a força caindo com o
   desfoque, também em pixels: fora de foco, a grade se apaga. */
float linhasDaGrade(vec2 pixel, vec2 passo, float desfoque) {
  vec2 borda = 0.5 - abs(fract(pixel) - 0.5);
  float meia = ${(LUZ_DA_SALA.projetores.grade.linha / 2).toFixed(6)};
  float borrado = 0.25 * desfoque;
  vec2 linha = 1.0 - smoothstep(vec2(meia - min(borrado, meia)), vec2(meia) + passo + borrado, borda);
  return max(linha.x, linha.y) / (1.0 + desfoque);
}

float vindoDe(float distancia) {
  return distancia < 0.01 ? 0.0 : exp(-distancia / ${numero(entreTelas.alcance)});
}

/* A tela do ponto: 0 a 3 as paredes A, B, C e D, 4 o piso. */
float telaDoPonto(vec3 ponto) {
  if (ponto.z < 0.01) return 4.0;
  if (ponto.x > metade.x - 0.01) return 0.0;
  if (ponto.y < -metade.y + 0.01) return 1.0;
  if (ponto.x < -metade.x + 0.01) return 2.0;
  return 3.0;
}

${naSombraEmGlsl()}
${luzDoTetoEmGlsl()}
/* A sombra dos dois corpos, pelo projetor da tela mais perto do ponto. */
float sombras(vec3 ponto, float tela) {
  vec3 projetor = vec3(0.0);
  float perto = 1e9;
  for (int i = 0; i < ${Math.max(1, PROJETORES.length)}; i++) {
    if (abs(projetores[i].w - tela) > 0.5) continue;
    float distancia = distance(ponto.xy, projetores[i].xy);
    if (distancia < perto) { perto = distancia; projetor = projetores[i].xyz; }
  }
  if (perto > 1e8) return 1.0;
  float luz = naSombra(ponto, projetor, corpo, ${numero(sombra.lente)}, ${numero(sombra.forca)});
  if (corpoDoBoneco.w > 0.0) luz *= naSombra(ponto, projetor, corpoDoBoneco, ${numero(sombra.lente)}, ${numero(sombra.forca)});
  return luz;
}

/* Para onde olha a face de cada tela, para dentro da sala: 0 a 3 as paredes A, B, C e D, 4 o piso. */
vec3 frenteDaTela(float tela) {
  if (tela < 0.5) return vec3(-1.0, 0.0, 0.0);
  if (tela < 1.5) return vec3(0.0, 1.0, 0.0);
  if (tela < 2.5) return vec3(1.0, 0.0, 0.0);
  if (tela < 3.5) return vec3(0.0, -1.0, 0.0);
  return vec3(0.0, 0.0, 1.0);
}

/* A luz que chega ao ponto de cada pedaço de parede, pelo fator de forma (a área, a distância e o ângulo nas duas
   pontas), com quem está no caminho fazendo sombra: a parede clara faz sombra larga e suave do lado oposto a ela. */
vec3 luzDasParedes(vec3 ponto, float tela) {
  vec3 frente = frenteDaTela(tela);
  vec3 soma = vec3(0.0);
  for (int k = 0; k < ${PEDACOS}; k++) {
    vec3 luz = luzDosPedacos[k];
    if (luz.r + luz.g + luz.b < 1e-4) continue;
    vec4 pedaco = pedacos[k];
    vec3 meio = vec3(pedaco.xy, altura * 0.5);
    vec3 ate = meio - ponto;
    float d2 = max(dot(ate, ate), 1e-6);
    float d = sqrt(d2);
    float fator = max(dot(frente, ate) / d, 0.0) * max(dot(frenteDaTela(pedaco.w), -ate) / d, 0.0) * pedaco.z / (3.14159 * d2 + pedaco.z);
    if (fator <= 0.0) continue;
    float largura = pedaco.z / altura;
    float passa = naSombra(ponto, meio, corpo, largura, 1.0);
    if (corpoDoBoneco.w > 0.0) passa *= naSombra(ponto, meio, corpoDoBoneco, largura, 1.0);
    soma += luz * fator * passa;
  }
  return soma;
}

/* Um número entre -1 e 1 que só depende de n: a diferença de cor de cada projetor. */
vec3 acaso(float n) {
  return fract(sin(vec3(n * 12.9898, n * 78.233, n * 37.719)) * 43758.5453) * 2.0 - 1.0;
}
${sombreador.fragmentShader}`.replace('#include <map_fragment>', `
  vec2 celula = vNaTela * vDivisao;
  vec2 noProjetor = (fract(celula) - 0.5) * 2.0;
  /* O foco e a franja de cor crescem do meio da imagem de cada projetor para as bordas, em pixels do projetor. */
  float longeDoMeio = dot(noProjetor, noProjetor) * 0.5;
  float desfoque = ${numero(projetores.foco.desfoque)} * longeDoMeio;
  float franja = ${numero(projetores.foco.franja)} * longeDoMeio;
  vec2 paraFora = normalize(noProjetor * vGrade / vDivisao + vec2(1e-6));
  vec2 pixel = vNaTela * vGrade;
  vec2 passo = fwidth(pixel);
  /* De longe, com o pixel do projetor menor que o da vista, os dois não aparecem: a fita é lida uma vez só. */
  float naVista = 1.0 / max(max(passo.x, passo.y), 1e-6);
#ifdef USE_MAP
  vec2 uvMapa = vMapUv;
  if (equirretangular > 0.5) {
    vec3 dir = vNaSala - vec3(0.0, 0.0, olhoDaSala);
    float yaw = atan(-dir.y, dir.x);
    float pitch = atan(dir.z, length(dir.xy));
    uvMapa = vec2(fract(0.5 + yaw / 6.28318530718), clamp(0.5 + pitch / 3.14159265359, 0.0, 1.0));
  }
  vec2 pixelNaFita = vFitaDaTela / vGrade;
  vec4 centro = daFita(uvMapa);
  vec3 naFita = centro.rgb;
  if (equirretangular < 0.5 && emModoLeve < 0.5) {
    vec2 dx = dFdx(uvMapa);
    vec2 dy = dFdy(uvMapa);
    /* Os dois entram aos poucos, sem degrau na distância em que o pixel do projetor passa do tamanho do da vista. */
    float comDesfoque = smoothstep(0.5, 1.0, desfoque * naVista);
    float comFranja = smoothstep(0.5, 1.0, franja * naVista);
    if (comDesfoque > 0.0) {
      vec2 d = pixelNaFita * desfoque * 0.5;
      vec3 borrada = (centro.rgb + daFitaPerto(uvMapa + d, dx, dy).rgb + daFitaPerto(uvMapa - d, dx, dy).rgb + daFitaPerto(uvMapa + vec2(d.x, -d.y), dx, dy).rgb + daFitaPerto(uvMapa + vec2(-d.x, d.y), dx, dy).rgb) / 5.0;
      naFita = mix(naFita, borrada, comDesfoque);
    }
    if (comFranja > 0.0) {
      vec2 f = paraFora * pixelNaFita * franja;
      naFita.r += comFranja * (daFitaPerto(uvMapa + f, dx, dy).r - centro.r);
      naFita.b += comFranja * (daFitaPerto(uvMapa - f, dx, dy).b - centro.b);
    }
  }
  diffuseColor *= vec4(max(naFita, 0.0), centro.a);
#endif
  diffuseColor.rgb = (${numero(LUZ_DA_SALA.nivel_do_preto)} + (1.0 - ${numero(LUZ_DA_SALA.nivel_do_preto)}) * diffuseColor.rgb) * vBrilhoDaTela;
  float marcas = 1.0 - ${numero(projetores.queda_nas_bordas)} * dot(noProjetor, noProjetor) * 0.5;
  vec2 tamanhoDaCelula = vTamanho / vDivisao;
  float tela = telaDoPonto(vNaSala);
  vec2 meuProjetor = min(floor(celula), vDivisao - 1.0);
  vec3 tom = acaso(tela * 7.0 + meuProjetor.x * 3.0 + meuProjetor.y);
  for (int e = 0; e < 2; e++) {
    if (vDivisao[e] < 1.5) continue;
    float juncao = clamp(floor(celula[e] + 0.5), 1.0, vDivisao[e] - 1.0);
    float metros = abs(celula[e] - juncao) * tamanhoDaCelula[e];
    float naJuncao = 1.0 - smoothstep(0.0, ${numero(projetores.juncao.largura / 2)}, metros);
    marcas += ${numero(projetores.juncao.brilho)} * naJuncao;
    vec2 vizinho = meuProjetor;
    vizinho[e] = celula[e] < juncao ? juncao : juncao - 1.0;
    tom = mix(tom, acaso(tela * 7.0 + vizinho.x * 3.0 + vizinho.y), 0.5 * naJuncao);
  }
  vec2 ateABorda = min(vNaTela, 1.0 - vNaTela) * vTamanho;
  float costura = 1.0 - ${numero(projetores.costura.forca)} * (1.0 - smoothstep(0.0, ${numero(projetores.costura.largura)}, min(ateABorda.x, ateABorda.y)));
  float dePerto = 1.0 - smoothstep(0.2, 0.4, max(passo.x, passo.y));
  /* A grade de cada cor sai um pouco deslocada para fora (o vermelho) e para dentro (o azul): a franja de perto. */
  vec2 deslocada = paraFora * franja;
  vec3 grade = 1.0 - ${numero(projetores.grade.forca)} * dePerto * vec3(
    linhasDaGrade(pixel - deslocada, passo, desfoque),
    linhasDaGrade(pixel, passo, desfoque),
    linhasDaGrade(pixel + deslocada, passo, desfoque));
  marcas *= costura * sombras(vNaSala, tela);
  diffuseColor.rgb *= grade * marcas * vLuzDaFace * (1.0 + ${numero(projetores.diferenca_de_cor)} * tom);
  if (tela > 3.5) {
    vec3 olho = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y);
    float deLado = 1.0 - clamp((olho.z - vNaSala.z) / max(distance(olho, vNaSala), 1e-4), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(luzes[4], vec3(0.3333))), ${numero(LUZ_DA_SALA.piso_de_lado.contraste)} * deLado);
    diffuseColor.rgb *= 1.0 - ${numero(LUZ_DA_SALA.piso_de_lado.brilho)} * deLado;
  }
  diffuseColor.rgb += ${numero(entreTelas.das_paredes)} * luzDasParedes(vNaSala, tela) + ${numero(entreTelas.reflexo)} * luzes[4] * vindoDe(vNaSala.z);
  /* As telas são brancas: a luz das luminárias volta inteira, por cima da imagem. */
  if (luzesDoTeto > 0.5) diffuseColor.rgb += vLuzDaFace * luzDoTeto(vNaSala, frenteDaTela(tela), corpo, corpoDoBoneco);`)
}

/* ---- a imagem nos corpos ----
   Quem fica no caminho de um projetor recebe no corpo a imagem dele: a cor da fita no ponto da tela aonde chegaria a
   reta que sai do projetor e passa pelo corpo, vezes a cor da roupa ou da pele e o ângulo da face com o projetor. Vale a
   regra das telas: o ponto só recebe de um projetor se fica entre ele e a tela dele, na parte da tela que ele acende
   (a do projetor dela mais perto), e o outro corpo, na frente, faz sombra. A luz soma à que já acende os corpos; os
   valores estão em `imagem_nas_pessoas` do JSON. */
const uniformesDoCorpo = {
  /** A fita que as telas mostram; até ela abrir, uma textura vazia, que não projeta nada. */
  fitaNoCorpo: { value: new THREE.Texture() },
  /** Cada tela, na ordem de `ORDEM_DAS_LUZES`: o primeiro canto, o lado do primeiro ao segundo canto e o do primeiro
      ao quarto, em metros, e onde ela fica na fita (esquerda, baixo, direita, alto). */
  cantoDaTela: { value: ORDEM_DAS_LUZES.map(() => new THREE.Vector3()) },
  ladoUDaTela: { value: ORDEM_DAS_LUZES.map(() => new THREE.Vector3()) },
  ladoVDaTela: { value: ORDEM_DAS_LUZES.map(() => new THREE.Vector3()) },
  naFitaDaTela: { value: ORDEM_DAS_LUZES.map(() => new THREE.Vector4()) },
  /** Quanto a imagem de cada tela clareia (`brilhoDaTela`). */
  brilhoNaFita: { value: ORDEM_DAS_LUZES.map(() => 1) },
}

/** Guarda onde cada tela fica na sala e na fita, para a imagem nos corpos. */
function guardarAsTelasParaOsCorpos(tela: TelaEm3D): void {
  const i = ORDEM_DAS_LUZES.indexOf(tela.tela)
  const [c0, c1, , c3] = tela.cantos
  const [[esquerda, baixo], , [direita, alto]] = tela.naFita
  uniformesDoCorpo.cantoDaTela.value[i]?.set(...c0)
  uniformesDoCorpo.ladoUDaTela.value[i]?.set(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2])
  uniformesDoCorpo.ladoVDaTela.value[i]?.set(c3[0] - c0[0], c3[1] - c0[1], c3[2] - c0[2])
  uniformesDoCorpo.naFitaDaTela.value[i]?.set(esquerda, baixo, direita, alto)
  uniformesDoCorpo.brilhoNaFita.value[i] = brilhoDaTela(tela, LUZ_DA_SALA.projetores)
}

/** Faz o material de uma parte do corpo receber a imagem dos projetores; `outro` é o corpo (x, y, o pé e o alto da
    cabeça) que pode ficar na frente dele, o mesmo vetor que o sombreador das telas lê. */
function projetarNoCorpo(materialDoCorpo: THREE.MeshLambertMaterial, outro: THREE.Vector4): void {
  materialDoCorpo.onBeforeCompile = (sombreador) => {
    const { forca, queda, aumento_maximo: aumentoMaximo, borda } = EQUIPAMENTOS.imagem_nas_pessoas
    const numero = (valor: number): string => valor.toFixed(6)
    const quantos = Math.max(1, PROJETORES.length)
    Object.assign(sombreador.uniforms, uniformesDoCorpo, { projetores: uniformes.projetores, outroCorpo: { value: outro }, luzesDoTeto: uniformes.luzesDoTeto, luminarias: uniformes.luminarias })
    sombreador.vertexShader = `varying vec3 vNoCorpo;
varying vec3 vNormalNoCorpo;
${sombreador.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 noMundoDoCorpo = modelMatrix * vec4(transformed, 1.0);
  vNoCorpo = vec3(noMundoDoCorpo.x, -noMundoDoCorpo.z, noMundoDoCorpo.y);
  vec3 normalNoMundo = inverseTransformDirection(transformedNormal, viewMatrix);
  vNormalNoCorpo = vec3(normalNoMundo.x, -normalNoMundo.z, normalNoMundo.y);`)
    sombreador.fragmentShader = `uniform sampler2D fitaNoCorpo;
uniform vec3 cantoDaTela[5];
uniform vec3 ladoUDaTela[5];
uniform vec3 ladoVDaTela[5];
uniform vec4 naFitaDaTela[5];
uniform float brilhoNaFita[5];
uniform vec4 projetores[${quantos}];
uniform vec4 outroCorpo;
varying vec3 vNoCorpo;
varying vec3 vNormalNoCorpo;

${naSombraEmGlsl()}
${luzDoTetoEmGlsl()}

/* Se o ponto da tela (x, y) é aceso pelo projetor i, e não por outro da mesma tela mais perto dele. */
bool acendidoPor(int i, vec2 naSala) {
  float meu = distance(naSala, projetores[i].xy);
  for (int j = 0; j < ${quantos}; j++) {
    if (j == i || abs(projetores[j].w - projetores[i].w) > 0.5) continue;
    if (distance(naSala, projetores[j].xy) < meu) return false;
  }
  return true;
}

/* A luz da imagem dos projetores no ponto do corpo, de face para a normal dada, no referencial da sala. */
vec3 imagemNoCorpo(vec3 ponto, vec3 normal) {
  vec3 soma = vec3(0.0);
  for (int i = 0; i < ${quantos}; i++) {
    vec3 projetor = projetores[i].xyz;
    int tela = int(projetores[i].w + 0.5);
    vec3 raio = ponto - projetor;
    float distancia = length(raio);
    float deFrente = distancia > 1e-4 ? dot(normal, -raio / distancia) : 0.0;
    if (deFrente <= 0.0) continue;
    vec3 canto = cantoDaTela[tela];
    vec3 u = ladoUDaTela[tela];
    vec3 v = ladoVDaTela[tela];
    vec3 frente = cross(u, v);
    float rumo = dot(frente, raio);
    if (abs(rumo) < 1e-6) continue;
    /* Até a tela, a reta anda s vezes o caminho do projetor ao ponto: com s acima de 1, o ponto fica antes da tela. */
    float s = dot(frente, canto - projetor) / rumo;
    if (s <= 1.0) continue;
    vec3 naSala = projetor + raio * s;
    vec3 desdeOCanto = naSala - canto;
    vec2 naTela = vec2(dot(desdeOCanto, u) / dot(u, u), dot(desdeOCanto, v) / dot(v, v));
    vec2 ateABorda = min(naTela, 1.0 - naTela) * vec2(length(u), length(v));
    float dentro = smoothstep(0.0, ${numero(borda)}, min(ateABorda.x, ateABorda.y));
    if (dentro <= 0.0 || !acendidoPor(i, naSala.xy)) continue;
    float passa = outroCorpo.w > 0.0 ? naSombra(ponto, projetor, outroCorpo, ${numero(LUZ_DA_SALA.sombra.lente)}, 1.0) : 1.0;
    if (passa <= 0.0) continue;
    vec4 lugar = naFitaDaTela[tela];
    vec3 cor = textureLod(fitaNoCorpo, mix(lugar.xy, lugar.zw, naTela), 0.0).rgb;
    cor = (${numero(LUZ_DA_SALA.nivel_do_preto)} + (1.0 - ${numero(LUZ_DA_SALA.nivel_do_preto)}) * cor) * brilhoNaFita[tela];
    soma += cor * deFrente * dentro * passa * min(pow(s, ${numero(queda)}), ${numero(aumentoMaximo)});
  }
  return ${numero(forca)} * soma;
}
${sombreador.fragmentShader}`.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * imagemNoCorpo(vNoCorpo, normalize(vNormalNoCorpo));
  /* As luminárias acendem o corpo por cima; o outro corpo, embaixo de uma delas, faz sombra. */
  if (luzesDoTeto > 0.5) totalEmissiveRadiance += diffuseColor.rgb * luzDoTeto(vNoCorpo, normalize(vNormalNoCorpo), outroCorpo, vec4(0.0));`)
  }
}

/* ---- o feixe no ar ----
   Cada projetor tem um cone de luz fraco até o retângulo da tela que ele acende, na cor média da imagem dele ali. O
   cone é desenhado pelas faces de trás, e cada ponto delas soma a luz espalhada no ar ao longo da reta do olho dentro
   do cone, em `feixe.amostras` pontos: perto da lente a luz é mais forte (cai com o quadrado da distância), e o ar a
   espalha mais para a frente que para os lados (a fase de Henyey-Greenstein, com `feixe.angulo`), de modo que o feixe
   quase some visto de lado e aparece olhando ao longo dele, para a lente. Com `feixe.sombra`, quem está no caminho o
   corta. */
const FEIXE = LUZ_DA_SALA.feixe
let feixes: THREE.Group | null = null
/** O feixe de cada projetor, na ordem de `equipamentos.projetores`, e a cor que cada um leva. */
let feixesDaSala: FeixeDoProjetor[] = []
const coresDosFeixes = PROJETORES.map(() => new THREE.Vector3())
const materiaisDosFeixes: THREE.ShaderMaterial[] = []

function sombreadorDoFeixe(): string {
  const numero = (valor: number): string => valor.toFixed(6)
  const sombra = FEIXE.sombra
    ? `passa = naSombra(ponto, lente, corpo, ${numero(LUZ_DA_SALA.sombra.lente)}, 1.0);
    if (corpoDoBoneco.w > 0.0) passa *= naSombra(ponto, lente, corpoDoBoneco, ${numero(LUZ_DA_SALA.sombra.lente)}, 1.0);`
    : ''
  return `uniform vec3 lente;
uniform vec4 planos[5];
uniform vec3 cor;
uniform vec4 corpo;
uniform vec4 corpoDoBoneco;
varying vec3 vNaSala;

${naSombraEmGlsl()}

void main() {
  vec3 olho = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y);
  vec3 ate = vNaSala - olho;
  float saida = length(ate);
  vec3 v = ate / max(saida, 1e-5);
  float entrada = 0.0;
  for (int k = 0; k < 5; k++) {
    float rumo = dot(planos[k].xyz, v);
    float fora = dot(planos[k].xyz, olho) - planos[k].w;
    if (rumo < 0.0 && fora > 0.0) entrada = max(entrada, -fora / rumo);
  }
  if (entrada >= saida) discard;
  float passo = (saida - entrada) / ${numero(FEIXE.amostras)};
  float acaso = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 tela = planos[4];
  float g = ${numero(FEIXE.angulo)};
  float soma = 0.0;
  for (int i = 0; i < ${FEIXE.amostras}; i++) {
    vec3 ponto = olho + v * (entrada + (float(i) + acaso) * passo);
    vec3 desdeALente = ponto - lente;
    float r = max(length(desdeALente), 1e-4);
    vec3 rumo = desdeALente / r;
    float ateATela = (tela.w - dot(tela.xyz, lente)) / max(dot(tela.xyz, rumo), 1e-4);
    float aumento = min(pow(ateATela / r, 2.0), ${numero(FEIXE.aumento_maximo)});
    float fase = (1.0 - g * g) / pow(1.0 + g * g + 2.0 * g * dot(rumo, v), 1.5);
    float passa = 1.0;
    ${sombra}
    soma += fase * aumento * passa;
  }
  gl_FragColor = vec4(cor * ${numero(FEIXE.forca * FEIXE.nevoa)} * soma * passo, 1.0);
}`
}

/** O cone de um projetor: a lente e o retângulo da tela, com o fundo um centímetro antes da tela, para não brigar com ela. */
function montarFeixe(feixe: FeixeDoProjetor, cor: THREE.Vector3): THREE.Mesh {
  const lente = new THREE.Vector3(...feixe.lente)
  const cantos = feixe.cantos.map((canto) => {
    const ponto = new THREE.Vector3(...canto)
    return ponto.addScaledVector(lente.clone().sub(ponto).normalize(), 0.01)
  })
  const geometria = new THREE.BufferGeometry().setFromPoints([lente, ...cantos].map((p) => noThree([p.x, p.y, p.z])))
  geometria.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 1, 4, 3])
  const materialDoFeixe = new THREE.ShaderMaterial({
    uniforms: {
      lente: { value: lente },
      planos: { value: feixe.planos.map(([x, y, z, d]) => new THREE.Vector4(x, y, z, d)) },
      cor: { value: cor },
      corpo: uniformes.corpo,
      corpoDoBoneco: uniformes.corpoDoBoneco,
    },
    vertexShader: `varying vec3 vNaSala;
void main() {
  vec4 mundo = modelMatrix * vec4(position, 1.0);
  vNaSala = vec3(mundo.x, -mundo.z, mundo.y);
  gl_Position = projectionMatrix * viewMatrix * mundo;
}`,
    fragmentShader: sombreadorDoFeixe(),
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  materiaisDosFeixes.push(materialDoFeixe)
  return new THREE.Mesh(geometria, materialDoFeixe)
}

/** A camada da câmera em que ficam os feixes: a vista normal não os desenha; o passo deles, sim. As camadas 1 e 2 são
    do RV, que desenha nelas o que só o olho esquerdo ou só o direito vê. */
const CAMADA_DOS_FEIXES = 3
/** As camadas do feixe como peça (`rv.feixe.modo` `peca`) e do halo das lentes (`rv.brilho.modo` `halo`): só a câmera do
    RV as liga, e só no modo delas. */
const CAMADA_DOS_FEIXES_NO_RV = 4
const CAMADA_DOS_HALOS = 5

/* ---- o feixe e o halo no RV ----
   Nos óculos, o feixe sai como peça da sala, desenhado uma vez junto com ela, sem imagem à parte. O cone é o mesmo, pelas
   faces de trás, e a luz no ar é somada em poucos pontos (`rv.feixe.amostras`) ao longo da reta do olho, com a mesma
   névoa, fase e queda do feixe de fora do RV; com `rv.feixe.sombra`, quem vê e o Luiz a apagam atrás deles, vistos da
   lente. A cor vem da imagem do projetor: a média dos pontos, pesada pela luz de cada um, dá uma reta que sai da lente, e
   a fita é lida uma vez no lugar da tela aonde ela chega, como a tela a mostra. As contas ficam no referencial da sala. */

/** Se a fita das telas é um vídeo (1) ou uma imagem (0): o vídeo chega à placa sem a conversão das cores, que o
    sombreador desfaz. */
const fitaDoVideo = { value: 0 }

function sombreadorDoFeixeNoRV(): string {
  const numero = (valor: number): string => valor.toFixed(6)
  const amostras = RV.feixe.amostras
  const sombra = RV.feixe.sombra
    ? `passa = naSombra(ponto, lente, corpo, ${numero(LUZ_DA_SALA.sombra.lente)}, 1.0);
    if (corpoDoBoneco.w > 0.0) passa *= naSombra(ponto, lente, corpoDoBoneco, ${numero(LUZ_DA_SALA.sombra.lente)}, 1.0);`
    : ''
  return `uniform vec3 lente;
uniform vec4 planos[5];
uniform vec4 corpo;
uniform vec4 corpoDoBoneco;
uniform sampler2D fita;
uniform float fitaDoVideo;
uniform vec3 canto;
uniform vec3 ladoU;
uniform vec3 ladoV;
uniform vec4 naFita;
uniform float brilho;
varying vec3 vNaSala;

${naSombraEmGlsl()}

void main() {
  vec3 olho = vec3(cameraPosition.x, -cameraPosition.z, cameraPosition.y);
  vec3 ate = vNaSala - olho;
  float saida = length(ate);
  vec3 v = ate / max(saida, 1e-5);
  float entrada = 0.0;
  for (int k = 0; k < 5; k++) {
    float rumo = dot(planos[k].xyz, v);
    float fora = dot(planos[k].xyz, olho) - planos[k].w;
    if (rumo < 0.0 && fora > 0.0) entrada = max(entrada, -fora / rumo);
  }
  if (entrada >= saida) discard;
  float passo = (saida - entrada) / ${numero(amostras)};
  vec4 tela = planos[4];
  float g = ${numero(LUZ_DA_SALA.feixe.angulo)};
  float soma = 0.0;
  vec3 centro = vec3(0.0);
  for (int i = 0; i < ${amostras}; i++) {
    vec3 ponto = olho + v * (entrada + (float(i) + 0.5) * passo);
    vec3 desdeALente = ponto - lente;
    float r = max(length(desdeALente), 1e-4);
    /* O feixe some aos poucos para a borda do cone (a menor distância às quatro faces, pelo ângulo visto da lente) e
       perto da lente, onde a conta da cor estica um pedaço mínimo da imagem. */
    float dentro = 1e9;
    for (int k = 0; k < 4; k++) dentro = min(dentro, planos[k].w - dot(planos[k].xyz, ponto));
    float suave = smoothstep(0.0, ${numero(RV.feixe.borda)}, dentro / r) * smoothstep(0.0, ${numero(RV.feixe.perto_da_lente)}, r);
    vec3 rumo = desdeALente / r;
    float ateATela = (tela.w - dot(tela.xyz, lente)) / max(dot(tela.xyz, rumo), 1e-4);
    float aumento = min(pow(ateATela / r, 2.0), ${numero(LUZ_DA_SALA.feixe.aumento_maximo)});
    float fase = (1.0 - g * g) / pow(1.0 + g * g + 2.0 * g * dot(rumo, v), 1.5);
    float passa = 1.0;
    ${sombra}
    float peso = fase * aumento * passa * suave;
    soma += peso;
    centro += ponto * peso;
  }
  if (soma <= 0.0) discard;
  vec3 rumo = normalize(centro / soma - lente);
  vec3 naTela = lente + rumo * (tela.w - dot(tela.xyz, lente)) / max(dot(tela.xyz, rumo), 1e-4);
  vec3 desdeOCanto = naTela - canto;
  vec2 lugar = naFita.xy + clamp(vec2(dot(desdeOCanto, ladoU), dot(desdeOCanto, ladoV)), 0.0, 1.0) * naFita.zw;
  vec4 lido = texture2D(fita, lugar);
  vec3 daFita = fitaDoVideo > 0.5 ? sRGBTransferEOTF(lido).rgb : lido.rgb;
  vec3 cor = (${numero(LUZ_DA_SALA.nivel_do_preto)} + (1.0 - ${numero(LUZ_DA_SALA.nivel_do_preto)}) * daFita) * brilho;
  gl_FragColor = vec4(cor * ${numero(LUZ_DA_SALA.feixe.forca * LUZ_DA_SALA.feixe.nevoa * RV.feixe.forca)} * soma * passo, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
}

/** O cone de um projetor como peça do RV, na geometria do cone de fora do RV, que lê a fita no lugar dele na tela. */
function montarFeixeNoRV(feixe: FeixeDoProjetor, geometria: THREE.BufferGeometry, brilhoDaTelaDele: number): THREE.Mesh {
  const [c0, c1, , c3] = feixe.cantos.map((canto) => new THREE.Vector3(...canto))
  const lado = (ate: THREE.Vector3): THREE.Vector3 => {
    const vetor = ate.clone().sub(c0!)
    return vetor.divideScalar(vetor.lengthSq())
  }
  const { x, y, largura, altura } = feixe.naFita
  const materialDoFeixe = new THREE.ShaderMaterial({
    uniforms: {
      lente: { value: new THREE.Vector3(...feixe.lente) },
      planos: { value: feixe.planos.map(([px, py, pz, d]) => new THREE.Vector4(px, py, pz, d)) },
      corpo: uniformes.corpo,
      corpoDoBoneco: uniformes.corpoDoBoneco,
      fita: uniformesDoCorpo.fitaNoCorpo,
      fitaDoVideo,
      canto: { value: c0 },
      ladoU: { value: lado(c1!) },
      ladoV: { value: lado(c3!) },
      /* O retângulo da fita vem com o alto em cima (y para baixo); a leitura usa o de baixo. */
      naFita: { value: new THREE.Vector4(x, 1 - y - altura, largura, altura) },
      brilho: { value: brilhoDaTelaDele },
    },
    vertexShader: `varying vec3 vNaSala;
void main() {
  vec4 mundo = modelMatrix * vec4(position, 1.0);
  vNaSala = vec3(mundo.x, -mundo.z, mundo.y);
  gl_Position = projectionMatrix * viewMatrix * mundo;
}`,
    fragmentShader: sombreadorDoFeixeNoRV(),
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  materiaisDosFeixes.push(materialDoFeixe)
  const cone = new THREE.Mesh(geometria, materialDoFeixe)
  cone.layers.set(CAMADA_DOS_FEIXES_NO_RV)
  return cone
}

/* O halo de cada lente (`rv.brilho.halo`): um quadrado sempre de frente para o olho, com a luz caindo do meio para a
   borda como uma gaussiana de raio `tamanho` graus da vista. O quadrado cobre três raios, onde a luz já some, e fica um
   centímetro à frente da lente, para não brigar com a frente da caixa do projetor. A força de cada um sai a cada quadro
   do clarão de olhar para a lente (`medirOfuscamento`). */
const RAIOS_NO_HALO = 3
const forcasDosHalos = PROJETORES.map(() => ({ value: 0 }))

function montarHalo(feixe: FeixeDoProjetor, cor: THREE.Vector3, forca: { value: number }): THREE.Mesh {
  const materialDoHalo = new THREE.ShaderMaterial({
    uniforms: { cor: { value: cor }, forca },
    vertexShader: `varying vec2 vNoHalo;
void main() {
  vec4 meio = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float distancia = length(meio.xyz);
  meio.xyz -= meio.xyz / max(distancia, 1e-4) * min(0.01, distancia * 0.5);
  vNoHalo = position.xy;
  meio.xy += position.xy * distancia * ${Math.tan(THREE.MathUtils.degToRad(RV.brilho.halo.tamanho * RAIOS_NO_HALO)).toFixed(6)};
  gl_Position = projectionMatrix * meio;
}`,
    fragmentShader: `uniform vec3 cor;
uniform float forca;
varying vec2 vNoHalo;
void main() {
  float a = length(vNoHalo) * ${RAIOS_NO_HALO.toFixed(1)};
  gl_FragColor = vec4(cor * forca * exp(-a * a), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  materiaisDosFeixes.push(materialDoHalo)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materialDoHalo)
  halo.position.copy(noThree(feixe.lente))
  halo.frustumCulled = false
  halo.layers.set(CAMADA_DOS_HALOS)
  return halo
}

/** A câmera de um olho para os passos depois da cena: as matrizes copiadas da câmera com que a cena saiu, sem que o
    three as refaça a partir da posição (as do RV vêm dos óculos, presas ao corpo que anda pela sala). */
const olhoDoPasso = new THREE.PerspectiveCamera()
olhoDoPasso.matrixAutoUpdate = false
olhoDoPasso.matrixWorldAutoUpdate = false

/** As câmeras com que a cena acabou de sair: a da vista ou, no RV e nos óculos no celular, uma por olho. */
function olhosDoQuadro(): THREE.PerspectiveCamera[] {
  if (renderizador !== null && renderizador.xr.isPresenting) return renderizador.xr.getCamera().cameras
  if (nosOculos.value) return olhosDosOculos.cameras
  return camera === null ? [] : [camera]
}

/* ---- os óculos no celular ----
   A tela deitada se divide em duas imagens, uma por olho (`oculos_no_celular` no JSON), e o giroscópio leva o olhar,
   também quando a cabeça tomba para o lado. A cena sai pelos dois olhos de uma vez (`ArrayCamera`), e os passos depois
   dela, como no RV, saem em cada olho; por fim a lente desfaz a curva dos óculos. */
const olhosDosOculos = new THREE.ArrayCamera(montarOsOlhos())
/** Quanto a cabeça tomba para o lado, em radianos, pelo giroscópio: só os óculos no celular o usam. */
let rolagem = 0

/** Põe os olhos dos óculos na cabeça (a câmera da vista) e a câmera que junta os dois numa abertura que cobre ambos,
    para o three não deixar de desenhar o que só um olho vê. */
function acertarOsOlhosDosOculos(): void {
  if (renderizador === null || camera === null) return
  camera.updateMatrixWorld()
  const tamanho = renderizador.getDrawingBufferSize(new THREE.Vector2())
  const olhos = olhosDosOculos.cameras
  if (olhos.length !== 2 || olhos[0] === undefined || olhos[1] === undefined) throw new Error('Os óculos no celular perderam um dos olhos.')
  acertarOsOlhos(camera, [olhos[0], olhos[1]], tamanho.x, tamanho.y, OCULOS_NO_CELULAR.distancia_entre_os_olhos, OCULOS_NO_CELULAR.campo)
  olhosDosOculos.position.copy(camera.position)
  olhosDosOculos.quaternion.copy(camera.quaternion)
  olhosDosOculos.fov = OCULOS_NO_CELULAR.campo
  olhosDosOculos.aspect = tamanho.x / tamanho.y
  olhosDosOculos.near = camera.near
  olhosDosOculos.far = camera.far
  olhosDosOculos.updateProjectionMatrix()
}

/** A lente dos óculos de papelão: cada metade da imagem é lida mais longe do meio dela, como pede a distorção. */
class PassoDaLente extends Pass {
  private readonly lente = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { imagem: { value: null }, proporcao: { value: 1 } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D imagem;
uniform float proporcao;
varying vec2 vUv;
void main() {
  float inicio = vUv.x < 0.5 ? 0.0 : 0.5;
  vec2 naMetade = vec2((vUv.x - inicio) * 2.0, vUv.y);
  vec2 p = (naMetade - 0.5) * 2.0 * vec2(proporcao, 1.0);
  float r2 = dot(p, p);
  vec2 lido = p * (1.0 + ${OCULOS_NO_CELULAR.distorcao.k1.toFixed(6)} * r2 + ${OCULOS_NO_CELULAR.distorcao.k2.toFixed(6)} * r2 * r2) / vec2(proporcao, 1.0) * 0.5 + 0.5;
  if (lido.x < 0.0 || lido.x > 1.0 || lido.y < 0.0 || lido.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  gl_FragColor = texture2D(imagem, vec2(inicio + lido.x * 0.5, lido.y));
}`,
    depthTest: false,
    depthWrite: false,
  }))

  override render(renderizadorDoPasso: THREE.WebGLRenderer, escrita: THREE.WebGLRenderTarget, leitura: THREE.WebGLRenderTarget): void {
    const uniformesDaLente = (this.lente.material as THREE.ShaderMaterial).uniforms
    uniformesDaLente.imagem!.value = leitura.texture
    uniformesDaLente.proporcao!.value = leitura.width / 2 / leitura.height
    renderizadorDoPasso.setRenderTarget(escrita)
    this.lente.render(renderizadorDoPasso)
  }

  override dispose(): void {
    this.lente.material.dispose()
    this.lente.dispose()
  }
}

/** Chama `desenharOlho` uma vez por olho, com o alvo recortado no lugar dele: a imagem dos dois olhos fica lado a lado
    no alvo inteiro, de `larguraInteira` pixels, e o alvo pode ser menor que ela, na mesma proporção. */
function emCadaOlho(renderizadorDoPasso: THREE.WebGLRenderer, alvo: THREE.WebGLRenderTarget, larguraInteira: number, desenharOlho: (olhoDaVez: THREE.PerspectiveCamera) => void): void {
  const olhos = olhosDoQuadro()
  const escala = alvo.width / larguraInteira
  for (const daVez of olhos) {
    olhoDoPasso.projectionMatrix.copy(daVez.projectionMatrix)
    olhoDoPasso.projectionMatrixInverse.copy(daVez.projectionMatrixInverse)
    olhoDoPasso.matrixWorld.copy(daVez.matrixWorld)
    olhoDoPasso.matrixWorldInverse.copy(daVez.matrixWorldInverse)
    if (olhos.length === 1) alvo.viewport.set(0, 0, alvo.width, alvo.height)
    else if (daVez.viewport === undefined) throw new Error('A câmera de um olho veio sem o lugar dele na imagem.')
    else alvo.viewport.copy(daVez.viewport).multiplyScalar(escala)
    renderizadorDoPasso.setRenderTarget(alvo)
    desenharOlho(olhoDoPasso)
  }
  alvo.viewport.set(0, 0, alvo.width, alvo.height)
}

/* Os feixes são lisos, então saem numa imagem menor que a vista (`feixe.resolucao`) e são somados a ela por cima, antes
   do brilho. Para quem está na frente cortar o feixe, a imagem menor recebe antes a profundidade da sala. */
class PassoDosFeixes extends Pass {
  private readonly alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true })
  private readonly soProfundidade = new THREE.MeshBasicMaterial({ colorWrite: false })
  private readonly soma = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { feixes: { value: this.alvo.texture } },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D feixes;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = vec4(texture2D(feixes, vUv).rgb, 1.0); }',
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  }))

  constructor(private readonly daCena: THREE.Scene) {
    super()
    this.needsSwap = false
  }

  /** No RV, o feixe sai numa resolução à parte (`rv.feixe.resolucao`). */
  override setSize(largura: number, altura: number): void {
    const resolucao = noRV.value ? RV.feixe.resolucao : FEIXE.resolucao
    this.alvo.setSize(Math.max(1, Math.round(largura * resolucao)), Math.max(1, Math.round(altura * resolucao)))
  }

  override render(renderizadorDoPasso: THREE.WebGLRenderer, _escrita: THREE.WebGLRenderTarget, leitura: THREE.WebGLRenderTarget): void {
    const { daCena } = this
    const [fundo, limparSozinho] = [daCena.background, renderizadorDoPasso.autoClear]
    renderizadorDoPasso.setRenderTarget(this.alvo)
    renderizadorDoPasso.setClearColor(0x000000, 1)
    renderizadorDoPasso.clear()
    renderizadorDoPasso.autoClear = false
    daCena.background = null
    emCadaOlho(renderizadorDoPasso, this.alvo, leitura.width, (olhoDaVez) => {
      olhoDaVez.layers.set(0)
      daCena.overrideMaterial = this.soProfundidade
      renderizadorDoPasso.render(daCena, olhoDaVez)
      daCena.overrideMaterial = null
      olhoDaVez.layers.set(CAMADA_DOS_FEIXES)
      renderizadorDoPasso.render(daCena, olhoDaVez)
    })
    daCena.background = fundo
    renderizadorDoPasso.setRenderTarget(leitura)
    this.soma.render(renderizadorDoPasso)
    renderizadorDoPasso.autoClear = limparSozinho
  }

  override dispose(): void {
    this.alvo.dispose()
    this.soProfundidade.dispose()
    this.soma.material.dispose()
    this.soma.dispose()
  }
}

/* ---- o ofuscamento ----
   Quem está dentro do feixe de um projetor e olha para a lente dele vê um clarão na cor da imagem dele, desenhado
   sobre a lente na vista e espalhado pelo brilho; a vista clareia e os olhos se acostumam a ele (`ofuscamento` no JSON). */
const OFUSCAMENTO = LUZ_DA_SALA.ofuscamento
/** Para cada projetor, a direção da lente vista da câmera e a cor do clarão dela (preta sem clarão). */
const uniformesDoOfuscamento = {
  direcoes: { value: PROJETORES.map(() => new THREE.Vector3(0, 0, -1)) },
  claroes: { value: PROJETORES.map(() => new THREE.Vector3()) },
  /** A projeção desfeita do olho que se desenha: dá a direção de cada ponto da vista, também nos dois olhos do RV. */
  projecaoInversa: { value: new THREE.Matrix4() },
}
/** A luminância somada dos clarões de agora, que os olhos seguem junto com a da sala. */
let luzDoOfuscamento = 0
let ultimoOfuscamento = ''

class PassoDoOfuscamento extends Pass {
  private readonly clarao = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { direcoes: uniformesDoOfuscamento.direcoes, claroes: uniformesDoOfuscamento.claroes, projecaoInversa: uniformesDoOfuscamento.projecaoInversa },
    vertexShader: 'varying vec2 vNaVista;\nvoid main() { vNaVista = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec3 direcoes[${Math.max(1, PROJETORES.length)}];
uniform vec3 claroes[${Math.max(1, PROJETORES.length)}];
uniform mat4 projecaoInversa;
varying vec2 vNaVista;
void main() {
  vec4 longe = projecaoInversa * vec4(vNaVista, 1.0, 1.0);
  vec3 raio = normalize(longe.xyz / longe.w);
  vec3 soma = vec3(0.0);
  for (int i = 0; i < ${Math.max(1, PROJETORES.length)}; i++) {
    if (claroes[i].r + claroes[i].g + claroes[i].b <= 0.0) continue;
    float angulo = acos(clamp(dot(raio, direcoes[i]), -1.0, 1.0)) / ${(OFUSCAMENTO.tamanho * Math.PI / 180).toFixed(6)};
    soma += claroes[i] * (exp(-angulo * angulo) + ${OFUSCAMENTO.veu.toFixed(6)});
  }
  gl_FragColor = vec4(soma, 1.0);
}`,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  }))

  constructor() {
    super()
    this.needsSwap = false
  }

  override render(renderizadorDoPasso: THREE.WebGLRenderer, _escrita: THREE.WebGLRenderTarget, leitura: THREE.WebGLRenderTarget): void {
    if (luzDoOfuscamento <= 0) return
    const limparSozinho = renderizadorDoPasso.autoClear
    renderizadorDoPasso.autoClear = false
    /* As direções das lentes são as da cabeça; cada olho só muda a projeção, que diz para onde aponta cada ponto dele. */
    emCadaOlho(renderizadorDoPasso, leitura, leitura.width, (olhoDaVez) => {
      uniformesDoOfuscamento.projecaoInversa.value.copy(olhoDaVez.projectionMatrixInverse)
      this.clarao.render(renderizadorDoPasso)
    })
    renderizadorDoPasso.autoClear = limparSozinho
  }

  override dispose(): void {
    this.clarao.material.dispose()
    this.clarao.dispose()
  }
}

/** Quanto o olho está de frente para a lente de um feixe: o cosseno entre a direção dele (da lente ao meio do
    retângulo que ele acende) e a da lente ao olho, e nada atrás do projetor. */
function deFrenteParaALente(feixe: FeixeDoProjetor, olhoNaSala: Ponto): number {
  const lente = new THREE.Vector3(...feixe.lente)
  const meio = feixe.cantos.reduce((soma, canto) => soma.add(new THREE.Vector3(...canto)), new THREE.Vector3()).divideScalar(4)
  const ateOOlho = new THREE.Vector3(...olhoNaSala).sub(lente).normalize()
  return Math.max(0, meio.sub(lente).normalize().dot(ateOOlho))
}

/** Mede o ofuscamento de cada lente para o olho de agora; diz se ele mudou. */
function medirOfuscamento(): boolean {
  if (camera === null) return false
  camera.updateMatrixWorld()
  const olhar = camera.getWorldDirection(new THREE.Vector3())
  const naCabeca = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
  const [noOlho, naDirecao]: [Ponto, Ponto] = [[naCabeca.x, -naCabeca.z, naCabeca.y], [olhar.x, -olhar.z, olhar.y]]
  luzDoOfuscamento = 0
  /* No RV, o clarão sai pelo passo (`rv.ofuscamento`) ou pelo halo das lentes; sem os dois, também não conta para os
     olhos se acostumarem. */
  const comHalo = noRV.value && RV.brilho.modo === 'halo'
  const desligado = noRV.value && !RV.ofuscamento && !comHalo
  const estado: string[] = []
  feixesDaSala.forEach((feixe, i) => {
    const quanto = desligado ? 0 : ofuscamentoDoFeixe(feixe, noOlho, naDirecao, OFUSCAMENTO)
    const cor = coresDosFeixes[i]!
    if (comHalo) forcasDosHalos[i]!.value = RV.brilho.halo.forca * quanto + RV.brilho.halo.fundo * deFrenteParaALente(feixe, noOlho)
    uniformesDoOfuscamento.claroes.value[i]?.copy(cor).multiplyScalar(noRV.value && !RV.ofuscamento ? 0 : quanto)
    uniformesDoOfuscamento.direcoes.value[i]?.copy(noThree(feixe.lente)).applyMatrix4(camera!.matrixWorldInverse).normalize()
    luzDoOfuscamento += quanto * (0.2126 * cor.x + 0.7152 * cor.y + 0.0722 * cor.z)
    estado.push(quanto.toFixed(4))
  })
  const agora = estado.join()
  const mudou = agora !== ultimoOfuscamento
  ultimoOfuscamento = agora
  return mudou
}

function montarFeixes(): THREE.Group {
  for (const materialDoFeixe of materiaisDosFeixes.splice(0)) materialDoFeixe.dispose()
  feixesDaSala = feixesDosProjetores(telasEm3D(props.sala, props.ordem, props.piso), LUZ_DA_SALA)
  const telas = telasEm3D(props.sala, props.ordem, props.piso)
  const grupo = new THREE.Group()
  feixesDaSala.forEach((feixe, i) => {
    const cone = montarFeixe(feixe, coresDosFeixes[i]!)
    cone.layers.set(CAMADA_DOS_FEIXES)
    const tela = telas.find((t) => t.tela === feixe.tela)
    if (tela === undefined) throw new Error(`A sala não tem a tela ${feixe.tela}, que um projetor ilumina.`)
    grupo.add(cone, montarFeixeNoRV(feixe, cone.geometry, brilhoDaTela(tela, LUZ_DA_SALA.projetores)), montarHalo(feixe, coresDosFeixes[i]!, forcasDosHalos[i]!))
  })
  return grupo
}

const materialDoTeto = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true })
/** Uma cópia pequena da fita, de onde se mede a luz de cada tela. */
const amostra = document.createElement('canvas')
amostra.width = 96
amostra.height = 32
const pincel = amostra.getContext('2d', { willReadFrequently: true })
let ultimaMedida = 0
/** A luz média da sala na última medida e a exposição da vista, que vai até a de `adaptacao` aos poucos. */
let luminancia: number | null = null
let exposicao = 1

/** Leva a exposição em direção à desejada; diz se ela mudou. */
function adaptarOsOlhos(segundos: number): boolean {
  if (renderizador === null || luminancia === null) return false
  const { luminancia_alvo: alvo, exposicao_maxima: maxima, segundos_para_o_escuro: paraOEscuro, segundos_para_o_claro: paraOClaro } = LUZ_DA_SALA.adaptacao
  /* Com as luzes do teto acesas, a vista se acostuma a uma sala bem mais clara que a da projeção. */
  const minima = comLuzesDoTeto.value ? LUZES_DO_TETO.exposicao_minima : LUZ_DA_SALA.adaptacao.exposicao_minima
  const vista = luminancia + OFUSCAMENTO.na_adaptacao * luzDoOfuscamento
  const desejada = THREE.MathUtils.clamp(alvo / Math.max(vista, 1e-4), minima, maxima)
  const tempo = desejada > exposicao ? paraOEscuro : paraOClaro
  const antes = exposicao
  exposicao += (desejada - exposicao) * Math.min(1, segundos / tempo)
  /* Perto do alvo, chega a ele: a aproximação sozinha nunca termina, e a vista desenharia para sempre. */
  if (Math.abs(desejada - exposicao) < 1e-3) exposicao = desejada
  renderizador.toneMappingExposure = exposicao
  return Math.abs(exposicao - antes) > 1e-4
}
let antes = performance.now()
const apertadas = new Set<string>()
let pedido = 0

/** O ponto da sala (x para a A, y para a D, z para cima) no three.js, que tem y para cima. */
function noThree([x, y, z]: Ponto): THREE.Vector3 {
  return new THREE.Vector3(x, z, -y)
}

/** O que o sombreador das telas lê de cada vértice: onde ele cai na tela (`naTela`, de 0 a 1), e daí na fita, como a
    projeção dela o acende, e quanto da luz a face dele recebe. */
function projetarNaTela(geometria: THREE.BufferGeometry, tela: TelaEm3D, naTela: [number, number][], luzDaFace: number[]): void {
  const { tamanho, divisao, pixels } = projecaoNaTela(tela, LUZ_DA_SALA.projetores)
  const [[esquerda, baixo], [direita], , [, alto]] = tela.naFita
  const emCadaVertice = (valor: [number, number]): number[] => naTela.flatMap(() => valor)
  geometria.setAttribute('uv', new THREE.Float32BufferAttribute(naTela.flatMap(([u, v]) => [esquerda + u * (direita - esquerda), baixo + v * (alto - baixo)]), 2))
  geometria.setAttribute('naTela', new THREE.Float32BufferAttribute(naTela.flat(), 2))
  geometria.setAttribute('tamanhoDaTela', new THREE.Float32BufferAttribute(emCadaVertice(tamanho), 2))
  geometria.setAttribute('divisao', new THREE.Float32BufferAttribute(emCadaVertice(divisao), 2))
  geometria.setAttribute('grade', new THREE.Float32BufferAttribute(emCadaVertice(pixels), 2))
  geometria.setAttribute('luzDaFace', new THREE.Float32BufferAttribute(luzDaFace, 1))
  geometria.setAttribute('fitaDaTela', new THREE.Float32BufferAttribute(emCadaVertice([direita - esquerda, alto - baixo]), 2))
  geometria.setAttribute('brilhoDaTela', new THREE.Float32BufferAttribute(naTela.map(() => brilhoDaTela(tela, LUZ_DA_SALA.projetores)), 1))
}

function montarTelas(): THREE.Group {
  const grupo = new THREE.Group()
  for (const tela of telasEm3D(props.sala, props.ordem, props.piso)) {
    guardarAsTelasParaOsCorpos(tela)
    const geometria = new THREE.BufferGeometry()
    geometria.setFromPoints(tela.cantos.map(noThree))
    projetarNaTela(geometria, tela, [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1, 1])
    geometria.setIndex([0, 1, 2, 0, 2, 3])
    grupo.add(new THREE.Mesh(geometria, material))
  }
  grupo.add(molduraDaPorta())
  return grupo
}

/** A moldura em volta do vão da porta: dois batentes e a peça de cima, saindo da parede, e o encosto entre as folhas. A projeção da parede cai nela
    como cai na parede; a frente devolve um pouco menos de luz, e os lados, menos ainda, porque a luz chega de viés. */
function molduraDaPorta(): THREE.Mesh {
  const { porta } = props.sala
  const parede = telasEm3D(props.sala, props.ordem, props.piso).find((tela) => tela.tela === porta.parede)
  if (parede === undefined) throw new Error(`A porta cita a parede ${porta.parede}, que a sala não tem.`)
  const [pe, , direito] = segmentosDaPorta(props.sala)
  if (pe === undefined || direito === undefined) throw new Error('A porta da sala veio sem o contorno.')
  const [c0, c1, , c3] = parede.cantos
  const medida = (de: Ponto, ate: Ponto): THREE.Vector3 => new THREE.Vector3(ate[0] - de[0], ate[1] - de[1], ate[2] - de[2])
  const aolado = medida(c0, c1)
  const paraCima = medida(c0, c3)
  const paraDentro = aolado.clone().cross(new THREE.Vector3(0, 0, 1)).normalize()
  const inicio = new THREE.Vector3(...pe[0])
  const larguraDoVao = medida(pe[0], direito[1]).dot(aolado.clone().normalize())
  const { largura, relevo, relevo_do_encosto: relevoDoEncosto, luz_na_frente: naFrente, luz_nos_lados: nosLados } = LUZ_DA_SALA.equipamentos.moldura_da_porta
  /* Cada peça: de onde a onde, ao longo da parede e para cima, em metros a partir do pé esquerdo do vão, e quanto ela
     sai da parede. A última é o encosto entre as duas folhas. */
  const encosto = porta.largura_do_encosto / 2
  const pecasDaMoldura: [number, number, number, number, number][] = [
    [-largura, 0, 0, porta.altura + largura, relevo],
    [larguraDoVao, larguraDoVao + largura, 0, porta.altura + largura, relevo],
    [0, larguraDoVao, porta.altura, porta.altura + largura, relevo],
    [larguraDoVao / 2 - encosto, larguraDoVao / 2 + encosto, 0, porta.altura, relevoDoEncosto],
  ]
  const direcaoAoLado = aolado.clone().normalize()
  const pontos: Ponto[] = []
  const naTela: [number, number][] = []
  const luzDaFace: number[] = []
  for (const [de, ate, baixo, cima, saida] of pecasDaMoldura) {
    const caixa = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
    const posicao = caixa.getAttribute('position')
    const normal = caixa.getAttribute('normal')
    for (let i = 0; i < posicao.count; i++) {
      const naSala = inicio.clone()
        .addScaledVector(direcaoAoLado, de + (posicao.getX(i) + 0.5) * (ate - de))
        .addScaledVector(new THREE.Vector3(0, 0, 1), baixo + (posicao.getY(i) + 0.5) * (cima - baixo))
        .addScaledVector(paraDentro, (posicao.getZ(i) + 0.5) * saida)
      pontos.push([naSala.x, naSala.y, naSala.z])
      const desdeOCanto = naSala.clone().sub(new THREE.Vector3(...c0))
      naTela.push([desdeOCanto.dot(aolado) / aolado.lengthSq(), desdeOCanto.dot(paraCima) / paraCima.lengthSq()])
      luzDaFace.push(normal.getZ(i) > 0.5 ? naFrente : nosLados)
    }
    caixa.dispose()
  }
  const geometria = new THREE.BufferGeometry().setFromPoints(pontos.map(noThree))
  projetarNaTela(geometria, parede, naTela, luzDaFace)
  return new THREE.Mesh(geometria, material)
}

/** Os projetores que passam do forro, cada um no seu vão. */
function projetoresNoVao(): Projetor[] {
  const forro = alturaDoForro(props.sala, LUZ_DA_SALA)
  const { profundidade } = EQUIPAMENTOS.vao_no_forro
  return PROJETORES.filter((projetor) => {
    if (projetor.z <= forro) return false
    if (projetor.z > forro + profundidade) throw new Error(`conteudo/sala-em-3d.json: o projetor da tela ${projetor.tela} tem o alto a ${projetor.z} m, acima do vão do forro, que vai até ${(forro + profundidade).toFixed(2)} m.`)
    return true
  })
}

/** Se um ponto do chão fica embaixo do vão de algum projetor. */
function noVao(x: number, y: number, vaos: Projetor[]): boolean {
  const { largura, comprimento } = EQUIPAMENTOS.vao_no_forro
  return vaos.some((projetor) => Math.abs(x - projetor.x) < largura / 2 && Math.abs(y - projetor.y) < comprimento / 2)
}

/** O forro, que não recebe projeção: só a luz que volta das telas, mais clara perto da parede que a manda, vezes a tinta
    escura dele. Fica `acima_das_telas.altura` acima do alto das telas e é aberto embaixo dos vãos dos projetores. */
function montarTeto(): THREE.Mesh {
  const grade = gradeDoTeto(props.sala, LUZ_DA_SALA.pontos_do_teto_por_metro, alturaDoForro(props.sala, LUZ_DA_SALA))
  const vaos = projetoresNoVao()
  pedacosNoTeto = pedacosDasParedes(props.sala, LUZ_DA_SALA.pedacos_por_parede)
  fatoresNoTeto = fatoresDoTeto(props.sala, grade, pedacosNoTeto)
  pedacosNoTeto.forEach(({ parede, cantos }, k) => {
    const [[ex, ey], [dx, dy]] = [cantos[0] ?? [0, 0, 0], cantos[1] ?? [0, 0, 0]]
    uniformes.pedacos.value[k]?.set((ex + dx) / 2, (ey + dy) / 2, Math.hypot(dx - ex, dy - ey) * props.sala.altura, PAREDES.indexOf(parede))
  })
  const geometria = new THREE.BufferGeometry().setFromPoints(grade.pontos.map(noThree))
  geometria.setAttribute('color', new THREE.Float32BufferAttribute(new Array<number>(grade.pontos.length * 3).fill(0), 3))
  const indices: number[] = []
  for (let j = 0; j < grade.linhas - 1; j++) {
    for (let i = 0; i < grade.colunas - 1; i++) {
      const a = j * grade.colunas + i
      const [x0, y0] = grade.pontos[a] ?? [0, 0]
      const [x1, y1] = grade.pontos[a + grade.colunas + 1] ?? [0, 0]
      if (noVao((x0 + x1) / 2, (y0 + y1) / 2, vaos)) continue
      indices.push(a, a + 1, a + grade.colunas + 1, a, a + grade.colunas + 1, a + grade.colunas)
    }
  }
  geometria.setIndex(indices)
  return new THREE.Mesh(geometria, materialDoTeto)
}

/* As peças da sala além das telas (a barra da porta, os projetores e as caixas de som) não recebem projeção: são
   acesas pela cor média das telas, como o teto. */
const { equipamentos: EQUIPAMENTOS } = LUZ_DA_SALA
const materialDaBarra = new THREE.MeshBasicMaterial()
const materialDosProjetores = new THREE.MeshBasicMaterial()
const materialDasCaixas = new THREE.MeshBasicMaterial()
/** A faixa acima das telas e os vãos do forro, vistos por dentro. */
const materialAcimaDasTelas = new THREE.MeshBasicMaterial({ side: THREE.BackSide })
let pecas: THREE.Group | null = null

/** Uma caixa com o meio em `meio`, o fundo na direção do rumo, inclinada para cima ou para baixo pela `inclinacao`. */
function peca(meio: Ponto, rumo: number, inclinacao: number, forma: FormaDaPeca, materialDaPeca: THREE.Material): THREE.Mesh {
  const [largura, altura, fundo] = forma.tamanho
  const caixa = new THREE.Mesh(new THREE.BoxGeometry(fundo, altura, largura), materialDaPeca)
  caixa.position.copy(noThree(meio))
  caixa.rotation.set(0, THREE.MathUtils.degToRad(rumo), THREE.MathUtils.degToRad(inclinacao), 'YZX')
  return caixa
}

/** A faixa escura entre o alto das telas e o forro, nas quatro paredes, e o vão de cada projetor que passa do forro:
    uma caixa aberta embaixo, vista por dentro. */
function montarFaixaEVaos(): THREE.Group {
  const grupo = new THREE.Group()
  const forro = alturaDoForro(props.sala, LUZ_DA_SALA)
  for (const tela of telasEm3D(props.sala, props.ordem, props.piso)) {
    if (tela.tela === 'piso') continue
    const [c0, c1] = tela.cantos
    const cantos: Ponto[] = [[c0[0], c0[1], props.sala.altura], [c1[0], c1[1], props.sala.altura], [c1[0], c1[1], forro], [c0[0], c0[1], forro]]
    const geometria = new THREE.BufferGeometry().setFromPoints(cantos.map(noThree))
    geometria.setIndex([0, 1, 2, 0, 2, 3])
    grupo.add(new THREE.Mesh(geometria, materialAcimaDasTelas))
  }
  const { largura, comprimento, profundidade } = EQUIPAMENTOS.vao_no_forro
  for (const projetor of projetoresNoVao()) {
    const vao = new THREE.Mesh(new THREE.BoxGeometry(largura, profundidade, comprimento), materialAcimaDasTelas)
    vao.position.copy(noThree([projetor.x, projetor.y, forro + profundidade / 2]))
    grupo.add(vao)
  }
  return grupo
}

/* ---- as luzes do teto ----
   Luminárias embutidas no forro, apagadas a não ser que se peça (botão no rodapé, tecla U; a escolha fica guardada no
   navegador e, sem ela, vale `ligadas_de_partida`). Acesas, acendem por cima as telas e as pessoas (`luzDoTetoEmGlsl`),
   e a luz delas que volta das telas soma à da projeção no forro, na faixa, nas peças, nas pessoas e nos olhos
   (`acender`). Apagadas, nenhum sombreador as conta. Os valores estão em `luzes_do_teto` do JSON. */
const LUZES_DO_TETO = LUZ_DA_SALA.luzes_do_teto
const CHAVE_DAS_LUZES_DO_TETO = `${prefixo}:luzes-do-teto`
const escolhaDasLuzesDoTeto = localStorage.getItem(CHAVE_DAS_LUZES_DO_TETO)
const comLuzesDoTeto = ref<boolean>(escolhaDasLuzesDoTeto === null ? LUZES_DO_TETO.ligadas_de_partida : escolhaDasLuzesDoTeto === '1')
uniformes.luzesDoTeto.value = comLuzesDoTeto.value ? 1 : 0

const CHAVE_DO_MODO_LEVE = `${prefixo}:modo-leve`
const escolhaDoModoLeve = localStorage.getItem(CHAVE_DO_MODO_LEVE)
const modoLeve = ref<boolean>(escolhaDoModoLeve === null ? (props.modoLeveDePartida ?? false) : escolhaDoModoLeve === '1')
uniformes.emModoLeve.value = modoLeve.value ? 1 : 0

function alternarModoLeve(): void {
  modoLeve.value = !modoLeve.value
  localStorage.setItem(CHAVE_DO_MODO_LEVE, modoLeve.value ? '1' : '0')
  uniformes.emModoLeve.value = modoLeve.value ? 1 : 0
  if (renderizador !== null) {
    renderizador.setPixelRatio(modoLeve.value ? 1 : Math.min(window.devicePixelRatio, 2))
    if (material.map !== null) {
      material.map.anisotropy = modoLeve.value ? 1 : renderizador.capabilities.getMaxAnisotropy()
      material.map.needsUpdate = true
    }
    aplicarOsPassos()
    ajustarTamanho()
  }
  pedirDesenho()
}
const materialDasLuminarias = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
const BRILHO_DA_LUMINARIA_ACESA = brilhoDaLuminariaAcesa(LUZ_DA_SALA)
const LUZ_DA_LUMINARIA = luzDaLuminariaNaVista(LUZ_DA_SALA)
/** Quanto das luminárias chega, em média, a cada tela e a cada pedaço de parede (`luzDasLuminariasNoRetangulo`). */
let luminariasNasTelas: Record<NomeDaTela, number> = { A: 0, B: 0, C: 0, D: 0, piso: 0 }
let luminariasNosPedacos: number[] = []

/** A face de baixo de cada luminária, um pouco abaixo do forro para não brigar com ele. Nenhuma pode cair num vão. */
function montarLuminarias(): THREE.Group {
  const grupo = new THREE.Group()
  const vaos = projetoresNoVao()
  const { tamanho, forma } = LUZES_DO_TETO
  const { largura, comprimento } = EQUIPAMENTOS.vao_no_forro
  luminariasNaSala(props.sala, LUZ_DA_SALA).forEach((ponto, i) => {
    const vao = vaos.find((projetor) => Math.abs(ponto[0] - projetor.x) < (largura + tamanho) / 2 && Math.abs(ponto[1] - projetor.y) < (comprimento + tamanho) / 2)
    if (vao !== undefined) throw new Error(`conteudo/sala-em-3d.json: a luminária em x ${ponto[0]}, y ${ponto[1]} cai no vão do projetor da tela ${vao.tela}.`)
    uniformes.luminarias.value[i]?.set(...ponto)
    const geometria = forma === 'redonda' ? new THREE.CircleGeometry(tamanho / 2, 32) : new THREE.PlaneGeometry(tamanho, tamanho)
    const face = new THREE.Mesh(geometria, materialDasLuminarias)
    face.position.copy(noThree([ponto[0], ponto[1], ponto[2] - 0.002]))
    face.rotation.x = Math.PI / 2
    grupo.add(face)
  })
  return grupo
}

/** Guarda quanto das luminárias chega a cada tela e a cada pedaço das paredes, que só muda com a sala. */
function medirAsLuminariasNasTelas(): void {
  const fontes = luminariasNaSala(props.sala, LUZ_DA_SALA)
  const telasDaSala = telasEm3D(props.sala, props.ordem, props.piso)
  luminariasNasTelas = Object.fromEntries(telasDaSala.map((tela) => [tela.tela, luzDasLuminariasNoRetangulo(tela.cantos, fontes, LUZES_DO_TETO)])) as Record<NomeDaTela, number>
  luminariasNosPedacos = pedacosNoTeto.map((pedaco) => luzDasLuminariasNoRetangulo(pedaco.cantos, fontes, LUZES_DO_TETO))
}

/** A luz que sai de uma tela somada à das luminárias que chega nela, quando estão acesas. */
function comAsLuminarias(luz: Luz, quanto: number): Luz {
  if (!comLuzesDoTeto.value) return luz
  return [luz[0] + LUZ_DA_LUMINARIA[0] * quanto, luz[1] + LUZ_DA_LUMINARIA[1] * quanto, luz[2] + LUZ_DA_LUMINARIA[2] * quanto]
}

function alternarAsLuzesDoTeto(): void {
  comLuzesDoTeto.value = !comLuzesDoTeto.value
  localStorage.setItem(CHAVE_DAS_LUZES_DO_TETO, comLuzesDoTeto.value ? '1' : '0')
  uniformes.luzesDoTeto.value = comLuzesDoTeto.value ? 1 : 0
  if (luzAcesa !== null) acender(luzAcesa, pedacosAcesos, feixesAcesos)
  pedirDesenho()
}

/** A barra de abrir da porta, um pouco afastada da parede, para dentro da sala. */
function barraDaPorta(): THREE.Mesh {
  const segmento = segmentosDaPorta(props.sala).at(-1)
  if (segmento === undefined) throw new Error('A porta da sala veio sem a barra.')
  const [inicio, fim] = [noThree(segmento[0]), noThree(segmento[1])]
  const meio = inicio.clone().add(fim).multiplyScalar(0.5)
  const paraDentro = new THREE.Vector3(-meio.x, 0, -meio.z).normalize().multiplyScalar(EQUIPAMENTOS.barra_da_porta.afastamento)
  const eixo = fim.clone().sub(inicio)
  const { espessura } = EQUIPAMENTOS.barra_da_porta
  const barra = new THREE.Mesh(new THREE.CylinderGeometry(espessura / 2, espessura / 2, eixo.length(), 12), materialDaBarra)
  barra.position.copy(meio.add(paraDentro))
  barra.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eixo.normalize())
  return barra
}

function montarPecas(): THREE.Group {
  const grupo = new THREE.Group()
  boneco = montarBoneco(BONECO, materiaisDoBoneco)
  boneco.corpo.visible = comBoneco.value
  if (comBoneco.value && !continuaDoQuadroAnterior) nascerAtras()
  corpoDeQuemVe = montarBoneco(medidasDeQuemVe(), materiaisDeQuemVe)
  corpoDeQuemVe.cabeca.visible = false
  corpoDeQuemVe.pescoco.visible = false
  grupo.add(barraDaPorta(), boneco.corpo, corpoDeQuemVe.corpo, luzNoBoneco)
  for (const parede of PAREDES) {
    luzDasParedes[parede].position.copy(noThree(LADO_DA_PAREDE[parede]))
    grupo.add(luzDasParedes[parede])
  }
  for (const projetor of EQUIPAMENTOS.projetores) grupo.add(peca(meioDoProjetor(projetor, EQUIPAMENTOS.projetor), projetor.rumo, projetor.inclinacao, EQUIPAMENTOS.projetor, materialDosProjetores))
  for (const caixa of EQUIPAMENTOS.caixas.filter((uma) => uma.visivel)) grupo.add(peca([caixa.x, caixa.y, caixa.z - EQUIPAMENTOS.caixa.tamanho[1] / 2], caixa.rumo, 0, EQUIPAMENTOS.caixa, materialDasCaixas))
  grupo.add(montarFaixaEVaos(), montarLuminarias())
  return grupo
}

/** Acende as peças com a cor média das telas. */
function acenderAsPecas(media: Luz, dasTelas: Record<NomeDaTela, Luz>): void {
  const pintar = (materialDaPeca: THREE.MeshBasicMaterial, [r, g, b]: Luz): void => {
    const k = EQUIPAMENTOS.refletancia
    materialDaPeca.color.setRGB(media[0] * r * k, media[1] * g * k, media[2] * b * k, THREE.LinearSRGBColorSpace)
  }
  pintar(materialDaBarra, EQUIPAMENTOS.barra_da_porta.cor)
  pintar(materialDosProjetores, EQUIPAMENTOS.projetor.cor)
  pintar(materialDasCaixas, EQUIPAMENTOS.caixa.cor)
  const apagada = LUZES_DO_TETO.cor_apagada
  const acesa: Luz = comLuzesDoTeto.value ? BRILHO_DA_LUMINARIA_ACESA : [0, 0, 0]
  const devolve = EQUIPAMENTOS.refletancia
  materialDasLuminarias.color.setRGB(media[0] * apagada[0] * devolve + acesa[0], media[1] * apagada[1] * devolve + acesa[1], media[2] * apagada[2] * devolve + acesa[2], THREE.LinearSRGBColorSpace)
  const { cor: tinta, refletancia } = LUZ_DA_SALA.acima_das_telas
  materialAcimaDasTelas.color.setRGB(media[0] * tinta[0] * refletancia, media[1] * tinta[1] * refletancia, media[2] * tinta[2] * refletancia, THREE.LinearSRGBColorSpace)
  const { refletancia: k, luz_nas_pessoas: nasPessoas } = EQUIPAMENTOS
  const propria = BONECO.luz_propria
  const de = (luz: Luz, fator: number, mais: number): Luz => [luz[0] * k * fator + mais, luz[1] * k * fator + mais, luz[2] * k * fator + mais]
  luzNoBoneco.color.setRGB(...de(media, nasPessoas.do_teto, propria), THREE.LinearSRGBColorSpace)
  luzNoBoneco.groundColor.setRGB(...de(dasTelas.piso, nasPessoas.do_piso, propria), THREE.LinearSRGBColorSpace)
  for (const parede of PAREDES) luzDasParedes[parede].color.setRGB(...de(dasTelas[parede], nasPessoas.das_paredes, 0), THREE.LinearSRGBColorSpace)
}

/* ---- o boneco ---- */

/* O Luiz, uma pessoa da altura do `boneco` do JSON, anda pela sala (src/boneco.ts), de um ponto sorteado a outro, virando aos
   poucos e às vezes parando, para dar a escala. É acesa por cima pela luz que volta das telas e faz sombra no piso. A
   tecla B a mostra e esconde, e a escolha fica guardada no navegador; sem escolha guardada, vale `ligado_de_partida`. */
const BONECO = EQUIPAMENTOS.boneco
const CHAVE_DO_BONECO = `${prefixo}:pessoa-na-sala`
const escolhaDoBoneco = localStorage.getItem(CHAVE_DO_BONECO)
const comBoneco = ref<boolean>(escolhaDoBoneco === null ? (props.luizDePartida ?? BONECO.ligado_de_partida) : escolhaDoBoneco === '1')
const materiaisDoBoneco = Object.fromEntries(PARTES_DA_ROUPA.map((parte) => [parte, new THREE.MeshLambertMaterial()])) as Record<ParteDaRoupa, THREE.MeshLambertMaterial>
for (const parte of PARTES_DA_ROUPA) {
  materiaisDoBoneco[parte].color.setRGB(...BONECO.cores[parte], THREE.LinearSRGBColorSpace)
  projetarNoCorpo(materiaisDoBoneco[parte], uniformes.corpo.value)
}
/** A luz nas pessoas: a do teto por cima e a do piso por baixo, e a de cada parede vinda do lado dela, de modo que o
    lado virado para uma parede clara fica claro, na cor dela. */
const luzNoBoneco = new THREE.HemisphereLight()
/** De que lado do meio da sala fica cada parede (A para +x, B para −y, C para −x, D para +y). */
const LADO_DA_PAREDE: Record<NomeDaParede, Ponto> = { A: [1, 0, 0], B: [0, -1, 0], C: [-1, 0, 0], D: [0, 1, 0] }
const luzDasParedes = Object.fromEntries(PAREDES.map((parede) => [parede, new THREE.DirectionalLight()])) as Record<NomeDaParede, THREE.DirectionalLight>
let boneco: BonecoMontado | null = null

/* O corpo de quem vê: o mesmo boneco, com a altura que põe os olhos dele no olho da sala, sem a cabeça (o olho está
   dentro dela) e sem o pescoço, que ninguém vê em si, um pouco atrás do olho, andando com quem anda. Olhando para baixo, vê-se o tronco, os braços e as pernas. */
const { corpo_de_quem_ve: CORPO_DE_QUEM_VE } = EQUIPAMENTOS
const materiaisDeQuemVe = Object.fromEntries(PARTES_DA_ROUPA.map((parte) => [parte, new THREE.MeshLambertMaterial()])) as Record<ParteDaRoupa, THREE.MeshLambertMaterial>
for (const parte of PARTES_DA_ROUPA) {
  materiaisDeQuemVe[parte].color.setRGB(...CORPO_DE_QUEM_VE.cores[parte], THREE.LinearSRGBColorSpace)
  projetarNoCorpo(materiaisDeQuemVe[parte], uniformes.corpoDoBoneco.value)
}
let corpoDeQuemVe: BonecoMontado | null = null
let faseDeQuemVe = 0

function medidasDeQuemVe(): typeof BONECO {
  return { ...BONECO, altura: props.sala.olho / (1 - 0.5 / BONECO.cabecas), cores: CORPO_DE_QUEM_VE.cores }
}

function moverOCorpoDeQuemVe(segundos: number): void {
  if (corpoDeQuemVe === null) return
  const medidas = medidasDeQuemVe()
  const rapidez = Math.hypot(velocidadeX, velocidadeY)
  const forca = Math.min(1, rapidez / COMO_ANDAR.velocidade)
  faseDeQuemVe += forca > 0.02 ? Math.max(rapidez, COMO_ANDAR.velocidade) / medidas.passo * Math.PI * segundos : 0
  const [cosseno, seno] = [Math.cos(olho.rumo), Math.sin(olho.rumo)]
  const atras = CORPO_DE_QUEM_VE.atras_do_olho
  corpoDeQuemVe.corpo.position.copy(noThree([olho.x - cosseno * atras, olho.y - seno * atras, subida]))
  corpoDeQuemVe.corpo.rotation.y = olho.rumo
  posar(corpoDeQuemVe, medidas, faseDeQuemVe, forca, { olharDeLado: 0, olharParaCima: 0, pesos: semGestos(), tempo: 0, olhosDeLado: 0, olhosParaCima: 0, piscar: 0, expressao: semExpressao(), poses: semPoses(), subida: 0 })
}
/* ---- os braços no RV ----
   Cada braço do corpo de quem vê vai até o controle da mesma mão, pela conta dos dois ossos (ombro e cotovelo), com o
   cotovelo dobrando para baixo. Sem o controle daquela mão, o braço fica no balanço do passo. */

/** O lugar de cada controle, filho do corpo no RV como a câmera, e a mão dele (vem com o aviso de ligado). */
const maosNoRV: { pegada: THREE.Group; pulso: THREE.XRHandSpace; mao: XRHandedness | null }[] = []
const PARA_BAIXO = new THREE.Vector3(0, -1, 0)
const noOmbro = new THREE.Vector3()
const noCotovelo = new THREE.Vector3()
const naMao = new THREE.Vector3()
const noAlvo = new THREE.Vector3()
const paraOAlvo = new THREE.Vector3()
const dobra = new THREE.Vector3()
const noControle = new THREE.Vector3()
const giroDoPai = new THREE.Quaternion()
const giroDoOsso = new THREE.Quaternion()
const giroDoAntebraco = new THREE.Quaternion()

function pegarOsControles(): void {
  if (renderizador === null || maosNoRV.length > 0) return
  for (const i of [0, 1]) {
    const pegada = renderizador.xr.getControllerGrip(i)
    /* Com as mãos sem controle (rastreio das mãos), o lugar é o pulso. */
    const pulso = renderizador.xr.getHand(i)
    const lugar = { pegada, pulso, mao: null as XRHandedness | null }
    pegada.addEventListener('connected', (evento) => { lugar.mao = evento.data?.handedness ?? null })
    pegada.addEventListener('disconnected', () => { lugar.mao = null })
    corpoNoRV.add(pegada, pulso)
    maosNoRV.push(lugar)
  }
}

/** Leva o ombro e o cotovelo de um braço para a mão chegar ao alvo, ou o mais perto dele que o braço alcança. */
function esticarOBraco(braco: { junta: THREE.Group; meio: THREE.Group; ponta: THREE.Object3D }, alvo: THREE.Vector3): void {
  braco.junta.getWorldPosition(noOmbro)
  braco.meio.getWorldPosition(noCotovelo)
  braco.ponta.getWorldPosition(naMao)
  const [doBraco, doAntebraco] = [noOmbro.distanceTo(noCotovelo), noCotovelo.distanceTo(naMao)]
  paraOAlvo.subVectors(alvo, noOmbro)
  const distancia = THREE.MathUtils.clamp(paraOAlvo.length(), Math.abs(doBraco - doAntebraco) + 1e-3, doBraco + doAntebraco - 1e-3)
  paraOAlvo.normalize()
  /* O cotovelo fica no círculo em que os dois ossos se encontram, do lado de baixo. */
  const aoLongo = (doBraco * doBraco + distancia * distancia - doAntebraco * doAntebraco) / (2 * distancia)
  const paraFora = Math.sqrt(Math.max(0, doBraco * doBraco - aoLongo * aoLongo))
  dobra.copy(PARA_BAIXO).addScaledVector(paraOAlvo, -PARA_BAIXO.dot(paraOAlvo))
  if (dobra.lengthSq() < 1e-6) dobra.set(0, 0, 1).addScaledVector(paraOAlvo, -paraOAlvo.z)
  dobra.normalize()
  noCotovelo.copy(noOmbro).addScaledVector(paraOAlvo, aoLongo).addScaledVector(dobra, paraFora)
  noAlvo.copy(noOmbro).addScaledVector(paraOAlvo, distancia)
  /* Os ossos pendem no -y da junta: cada um gira de lá para a direção nova, no mundo, e volta ao giro do pai. */
  braco.junta.parent?.getWorldQuaternion(giroDoPai)
  giroDoOsso.setFromUnitVectors(PARA_BAIXO, naMao.subVectors(noCotovelo, noOmbro).normalize())
  braco.junta.quaternion.copy(giroDoPai.invert().multiply(giroDoOsso))
  giroDoAntebraco.setFromUnitVectors(PARA_BAIXO, naMao.subVectors(noAlvo, noCotovelo).normalize())
  braco.meio.quaternion.copy(giroDoOsso.invert().multiply(giroDoAntebraco))
}

function levarOsBracosAsMaos(): void {
  if (corpoDeQuemVe === null) return
  corpoNoRV.updateMatrixWorld(true)
  corpoDeQuemVe.corpo.updateMatrixWorld(true)
  for (const { pegada, pulso, mao } of maosNoRV) {
    if (mao !== 'left' && mao !== 'right') continue
    const articulacao = pulso.joints.wrist
    if (pegada.visible) pegada.getWorldPosition(noControle)
    else if (articulacao !== undefined && articulacao.visible) articulacao.getWorldPosition(noControle)
    else continue
    /* O braço de índice 1 é o direito (o da mão que sobe à cabeça em `posar`). */
    const braco = corpoDeQuemVe.bracos[mao === 'right' ? 1 : 0]
    esticarOBraco(braco, noControle)
    braco.junta.updateMatrixWorld(true)
  }
}

const caminhada = { x: 0, y: 0, rumo: 0, velocidade: 0, alvo: [0, 0] as [number, number], pausa: 0, fase: 0, tempo: 0 }
/** Para onde a cabeça quer olhar e para onde olha agora, quando ela troca de olhar, e o coçar da cabeça: até quando e quanto. */
const gestos = {
  alvoDeLado: 0, alvoParaCima: 0, olharDeLado: 0, olharParaCima: 0, proximoOlhar: 0, paraQuemVe: false,
  /** O gesto da pausa de agora, até quando ele dura, e quanto cada gesto está feito, de 0 a 1. */
  gesto: null as GestoDaPausa | null, gestoAte: -1, pesos: semGestos(),
  /** A expressão do rosto de agora, até quando ela dura, quando vem a próxima, e quanto o rosto está em cada uma. */
  expressao: null as Expressao | null, expressaoAte: -1, proximaExpressao: 0, rosto: semExpressao(),
  /** Os olhos: o pulo de leve de agora, quando vem o próximo, onde estão, e quando começa a próxima piscada. */
  pulo: [0, 0] as [number, number], proximoPulo: 0, olhosDeLado: 0, olhosParaCima: 0, proximaPiscada: 2, piscar: 0,
}
const continuaDoQuadroAnterior = doLuiz.guardado !== null
if (doLuiz.guardado !== null) {
  Object.assign(caminhada, doLuiz.guardado.caminhada)
  Object.assign(gestos, doLuiz.guardado.gestos)
}

/** Para onde fica um ponto da sala, visto do boneco: o giro em relação à frente dele e a inclinação, em radianos. */
function rumoAoPonto([px, py, pz]: Ponto): { deLado: number; paraCima: number } {
  const c = caminhada
  const [dx, dy] = [px - c.x, py - c.y]
  const deLado = anguloAte(c.rumo, [c.x, c.y], [px, py])
  const olhosDoBoneco = BONECO.altura * (1 - 0.5 / BONECO.cabecas)
  const paraCima = Math.atan2(pz - olhosDoBoneco, Math.max(0.3, Math.hypot(dx, dy)))
  return { deLado, paraCima }
}

/** Para onde fica quem está na vista, visto do boneco: o olho dele, agachado ou no ar. */
function rumoAQuemVe(): { deLado: number; paraCima: number } {
  return rumoAoPonto([olho.x, olho.y, props.sala.olho + subida - COMO_ANDAR.agachar.descida * agachado])
}

function semExpressao(): Record<Expressao, number> {
  return Object.fromEntries(EXPRESSOES.map((nome) => [nome, 0])) as Record<Expressao, number>
}

/** Uma expressão sorteada pelas chances do JSON; o que sobra das chances é o rosto parado. */
function sortearAExpressao(): Expressao | null {
  let sorteio = Math.random()
  for (const nome of EXPRESSOES) {
    sorteio -= BONECO.expressoes.chances[nome]
    if (sorteio < 0) return nome
  }
  return null
}

function semGestos(): Record<GestoDaPausa, number> {
  return Object.fromEntries(GESTOS_DA_PAUSA.map((nome) => [nome, 0])) as Record<GestoDaPausa, number>
}

/** Numa pausa, no máximo um gesto: cada um, em ordem sorteada, tem a sua chance; quase sempre, nenhum. */
function sortearOGesto(): GestoDaPausa | null {
  const ordem = [...GESTOS_DA_PAUSA].sort(() => Math.random() - 0.5)
  return ordem.find((nome) => Math.random() < BONECO.gestos[nome].chance) ?? null
}

function gesticular(segundos: number, parado: boolean): void {
  const g = gestos
  const t = caminhada.tempo
  const alvoDaSurpresa = surpresa === null ? null : rumoDaSurpresa(surpresa.olhar)
  if (t >= g.proximoOlhar && alvoDaSurpresa === null) {
    const amplitude = THREE.MathUtils.degToRad(parado ? BONECO.olhar.parado : BONECO.olhar.andando)
    g.paraQuemVe = Math.random() < BONECO.olhar.para_quem_ve
    if (g.paraQuemVe && Math.random() < BONECO.expressoes.sorrir_para_quem_ve) {
      g.expressao = 'sorriso'
      g.expressaoAte = t + BONECO.expressoes.segundos
    }
    g.alvoDeLado = (Math.random() * 2 - 1) * amplitude
    g.alvoParaCima = (Math.random() * 2 - 1) * amplitude * 0.3
    g.proximoOlhar = t + BONECO.olhar.segundos * (0.5 + Math.random()) * (g.paraQuemVe ? 2 : 1)
  }
  if (alvoDaSurpresa !== null || g.paraQuemVe) {
    const alcance = THREE.MathUtils.degToRad(BONECO.olhar.parado)
    const { deLado, paraCima } = alvoDaSurpresa ?? rumoAQuemVe()
    g.alvoDeLado = THREE.MathUtils.clamp(deLado, -alcance, alcance)
    g.alvoParaCima = paraCima
  }
  const suave = Math.min(1, segundos * 2.5)
  g.olharDeLado += (g.alvoDeLado - g.olharDeLado) * suave
  g.olharParaCima += (g.alvoParaCima - g.olharParaCima) * suave
  if (surpresa !== null) {
    g.expressao = rostoDaSurpresa(surpresa)
    g.expressaoAte = t + BONECO.expressoes.segundos
    g.proximaExpressao = Math.max(g.proximaExpressao, g.expressaoAte)
  } else if (t >= g.proximaExpressao) {
    g.expressao = sortearAExpressao()
    g.expressaoAte = t + BONECO.expressoes.segundos * (0.6 + Math.random() * 0.8)
    g.proximaExpressao = t + BONECO.expressoes.a_cada * (0.5 + Math.random())
  }
  for (const nome of EXPRESSOES) {
    const alvo = g.expressao === nome && t < g.expressaoAte ? 1 : 0
    g.rosto[nome] += (alvo - g.rosto[nome]) * Math.min(1, segundos * 4)
  }
  for (const nome of GESTOS_DA_PAUSA) {
    const alvo = g.gesto === nome && t < g.gestoAte ? 1 : 0
    g.pesos[nome] += (alvo - g.pesos[nome]) * Math.min(1, segundos * 2.5)
  }
  /* Os olhos vão antes da cabeça para onde ela vai olhar (a diferença entre o alvo e onde ela está) e, além disso, pulam
     de leve de um ponto a outro; o pulo é rápido, como o do olho de verdade. */
  const alcance = THREE.MathUtils.degToRad(BONECO.olhos.alcance)
  if (t >= g.proximoPulo) {
    g.pulo = [(Math.random() * 2 - 1) * alcance * 0.4, (Math.random() * 2 - 1) * alcance * 0.25]
    g.proximoPulo = t + BONECO.olhos.segundos * (0.4 + Math.random() * 1.2)
  }
  const olhosDeLado = THREE.MathUtils.clamp(g.alvoDeLado - g.olharDeLado + (g.paraQuemVe ? 0 : g.pulo[0]), -alcance, alcance)
  const olhosParaCima = THREE.MathUtils.clamp(g.alvoParaCima - g.olharParaCima + (g.paraQuemVe ? 0 : g.pulo[1]), -alcance, alcance)
  const rapido = Math.min(1, segundos * 25)
  g.olhosDeLado += (olhosDeLado - g.olhosDeLado) * rapido
  g.olhosParaCima += (olhosParaCima - g.olhosParaCima) * rapido
  /* A piscada fecha e abre o olho em `piscada` segundos; a próxima vem num intervalo sorteado em volta de `piscar_a_cada`. */
  const desdeAPiscada = t - g.proximaPiscada
  g.piscar = desdeAPiscada >= 0 && desdeAPiscada <= BONECO.olhos.piscada ? Math.sin(desdeAPiscada / BONECO.olhos.piscada * Math.PI) : 0
  if (desdeAPiscada > BONECO.olhos.piscada) g.proximaPiscada = t + BONECO.olhos.piscar_a_cada * (0.3 + Math.random() * 1.4)
}

function sortearOAlvo(): [number, number] {
  const [meiaLargura, meioComprimento] = [Math.max(0, props.sala.largura / 2 - BONECO.margem), Math.max(0, props.sala.comprimento / 2 - BONECO.margem)]
  return [(Math.random() * 2 - 1) * meiaLargura, (Math.random() * 2 - 1) * meioComprimento]
}

function andarOBoneco(segundos: number): void {
  if (boneco === null || !comBoneco.value) return
  const c = caminhada
  talvezCochilar()
  const subidaDoBoneco = seguirASurpresa(segundos)
  const [dx, dy] = [c.alvo[0] - c.x, c.alvo[1] - c.y]
  const distancia = Math.hypot(dx, dy)
  let desejada = 0
  let virado = 0
  if (c.pausa > 0 || surpresa !== null) {
    c.pausa -= segundos
    /* Numa surpresa, ele para e, se ela pede, vira o corpo inteiro para onde olha. */
    const alvoDoCorpo = surpresa !== null && surpresa.virar ? rumoDaSurpresa(surpresa.olhar) : null
    if (alvoDoCorpo !== null) {
      const giro = THREE.MathUtils.degToRad(BONECO.giro) * segundos
      virado = THREE.MathUtils.clamp(alvoDoCorpo.deLado, -giro, giro)
      c.rumo += virado
    }
    /* Olhando para quem vê, parada, ela vira o corpo quando a cabeça não alcança. */
    const alcance = THREE.MathUtils.degToRad(BONECO.olhar.parado)
    const { deLado } = rumoAQuemVe()
    if (alvoDoCorpo === null && gestos.paraQuemVe && Math.abs(deLado) > alcance * 0.8) {
      const giro = THREE.MathUtils.degToRad(BONECO.giro) * segundos
      virado = THREE.MathUtils.clamp(deLado - Math.sign(deLado) * alcance * 0.3, -giro, giro)
      c.rumo += virado
    }
  }
  else if (distancia < 0.3) {
    c.alvo = sortearOAlvo()
    c.pausa = BONECO.pausa.minima + Math.random() * (BONECO.pausa.maxima - BONECO.pausa.minima)
    gestos.gesto = sortearOGesto()
    if (gestos.gesto !== null) gestos.gestoAte = c.tempo + Math.min(BONECO.gestos[gestos.gesto].segundos, c.pausa)
  } else {
    /* Quem vê no caminho: perto e à frente, ele contorna pelo lado de fora, tanto mais quanto mais perto; se o ponto de
       chegada caiu junto de quem vê, escolhe outro. */
    let rumoDesejado = Math.atan2(dy, dx)
    const [ox, oy] = [olho.x - c.x, olho.y - c.y]
    const ateQuemVe = Math.hypot(ox, oy)
    if (Math.hypot(c.alvo[0] - olho.x, c.alvo[1] - olho.y) < BONECO.espaco * 1.5) c.alvo = sortearOAlvo()
    if (ateQuemVe < BONECO.desvio && ateQuemVe < distancia && ox * dx + oy * dy > 0) {
      const lado = Math.sign(dx * oy - dy * ox) || 1
      const tangente = Math.atan2(oy, ox) - lado * Math.PI / 2
      const peso = THREE.MathUtils.clamp(1 - (ateQuemVe - BONECO.espaco) / (BONECO.desvio - BONECO.espaco), 0, 1)
      rumoDesejado += Math.atan2(Math.sin(tangente - rumoDesejado), Math.cos(tangente - rumoDesejado)) * peso
    }
    const desvio = Math.atan2(Math.sin(rumoDesejado - c.rumo), Math.cos(rumoDesejado - c.rumo))
    const giro = THREE.MathUtils.degToRad(BONECO.giro) * segundos
    virado = THREE.MathUtils.clamp(desvio, -giro, giro)
    c.rumo += virado
    desejada = BONECO.velocidade * Math.min(1, distancia / 0.8) * THREE.MathUtils.clamp(Math.cos(desvio), 0.25, 1)
  }
  c.velocidade += (desejada - c.velocidade) * Math.min(1, segundos / COMO_ANDAR.inercia)
  if (c.velocidade < 1e-3 && desejada === 0) c.velocidade = 0
  const andado = c.velocidade * segundos
  let [passoX, passoY] = [Math.cos(c.rumo) * andado, Math.sin(c.rumo) * andado]
  /* Ele não entra em quem vê: junto dele, a parte do passo que se aproxima some, e ele escorrega pelo lado. */
  const [rx, ry] = [c.x - olho.x, c.y - olho.y]
  const raio = Math.hypot(rx, ry)
  if (raio < BONECO.espaco && raio > 1e-6) {
    const aproximando = (passoX * rx + passoY * ry) / raio
    if (aproximando < 0) [passoX, passoY] = [passoX - aproximando * rx / raio, passoY - aproximando * ry / raio]
  }
  c.x += passoX
  c.y += passoY
  /* O passo tem sempre a mesma cadência; andando devagar ou virando no lugar, a passada só encurta. Assim o pé de apoio
     não escorrega no chão quando ela freia, para ou muda de rumo. */
  const girando = segundos > 0 ? Math.abs(virado) / segundos / THREE.MathUtils.degToRad(BONECO.giro) : 0
  const forca = Math.min(1, Math.max(c.velocidade / BONECO.velocidade, 0.5 * girando))
  c.fase += forca > 0.02 ? BONECO.velocidade / BONECO.passo * Math.PI * segundos : 0
  c.tempo += segundos
  gesticular(segundos, c.pausa > 0)
  boneco.corpo.position.copy(noThree([c.x, c.y, 0]))
  boneco.corpo.rotation.y = c.rumo
  posar(boneco, BONECO, c.fase, forca, {
    olharDeLado: gestos.olharDeLado, olharParaCima: gestos.olharParaCima, pesos: gestos.pesos, tempo: c.tempo,
    olhosDeLado: gestos.olhosDeLado, olhosParaCima: gestos.olhosParaCima, piscar: Math.max(gestos.piscar, pesosDasPoses.cochilar), expressao: gestos.rosto,
    poses: pesosDasPoses, subida: subidaDoBoneco,
  })
  uniformes.corpoDoBoneco.value.set(c.x, c.y, 0, BONECO.altura)
  precisaDesenhar = true
}

/** Põe o boneco atrás de quem vê, a `atras` metros, dentro da sala, de frente para ele, e o faz esperar antes de andar. */
function nascerAtras(): void {
  const c = caminhada
  const [meiaLargura, meioComprimento] = [props.sala.largura / 2 - BONECO.margem / 2, props.sala.comprimento / 2 - BONECO.margem / 2]
  c.x = THREE.MathUtils.clamp(olho.x - Math.cos(olho.rumo) * BONECO.atras, -meiaLargura, meiaLargura)
  c.y = THREE.MathUtils.clamp(olho.y - Math.sin(olho.rumo) * BONECO.atras, -meioComprimento, meioComprimento)
  c.rumo = Math.atan2(olho.y - c.y, olho.x - c.x)
  c.velocidade = 0
  c.alvo = sortearOAlvo()
  c.pausa = BONECO.pausa.minima
  surpresa = null
  gestos.paraQuemVe = true
  gestos.proximoOlhar = c.tempo + BONECO.olhar.segundos
  gestos.gesto = sortearOGesto()
  if (gestos.gesto !== null) gestos.gestoAte = c.tempo + Math.min(BONECO.gestos[gestos.gesto].segundos, c.pausa)
}

function alternarOBoneco(): void {
  comBoneco.value = !comBoneco.value
  localStorage.setItem(CHAVE_DO_BONECO, comBoneco.value ? '1' : '0')
  if (comBoneco.value) nascerAtras()
  if (boneco !== null) boneco.corpo.visible = comBoneco.value
  if (!comBoneco.value) {
    uniformes.corpoDoBoneco.value.set(0, 0, 0, 0)
    surpresa = null
  }
  pedirDesenho()
}

/* ---- as surpresas do Luiz ----
   Sem botão nem aviso: ele imita quem agacha ou pula à vista dele, acena a um clique e se irrita com muitos, olha para a
   parede que clareia de repente no filme, aplaude quando o vídeo acaba e cochila sentado quando ninguém mexe. Uma por
   vez; a caminhada e os gestos de sempre voltam quando ela acaba. Os valores estão em `boneco.surpresas` do JSON e as
   contas, em src/surpresasDoLuiz.ts. */
const SURPRESAS = BONECO.surpresas
/** Da mais forte para a mais fraca: uma surpresa só começa se a que está em curso não for mais forte que ela. Acordar
    vem antes de tudo, porque qualquer movimento o acorda; o aplauso só acontece uma vez por vídeo; o que quem vê faz
    com ele (clicar, imitar) vem antes do filme; o cochilo, só quando nada mais acontece. */
const PRIORIDADE = ['susto', 'aplauso', 'irritado', 'acenar', 'cansado', 'imitar', 'assistir', 'cochilo'] as const
type NomeDaSurpresa = (typeof PRIORIDADE)[number]
type OlharDaSurpresa = { para: 'quem_ve' } | { para: 'frente' } | { para: 'ponto'; ponto: Ponto }

interface SurpresaEmCurso {
  nome: NomeDaSurpresa
  /** Até quando ela dura, no relógio da caminhada. */
  ate: number
  /** As poses em sequência, cada uma a partir de um momento; null é de pé, sem pose. */
  etapas: { pose: PoseDaSurpresa | null; de: number }[]
  olhar: OlharDaSurpresa
  /** Se ele vira o corpo inteiro para onde olha. */
  virar: boolean
  /** O rosto quando a pose não diz um. */
  rosto: Expressao | null
  pulo: { de: number; pulo: PuloDoBoneco } | null
  /** O que ele faz quando ela acaba. */
  depois: (() => void) | null
}

let surpresa: SurpresaEmCurso | null = null
const pesosDasPoses = semPoses()
/** As repetições de quem vê, para ele se cansar de imitar, e os cliques, para ele se irritar. */
const imitacoes = { vezes: 0, ultima: -Infinity }
const cliques = { vezes: 0, primeiro: -Infinity }
const memoriaDoBrilho: MemoriaDoBrilho = { media: null }
let ultimaLeituraDoBrilho = -Infinity
let ultimoClarao = -Infinity
let ultimoMovimento = performance.now()
const raio = new THREE.Raycaster()

function semPoses(): Record<PoseDaSurpresa, number> {
  return Object.fromEntries(POSES_DAS_SURPRESAS.map((nome) => [nome, 0])) as Record<PoseDaSurpresa, number>
}

function podeComecar(nome: NomeDaSurpresa): boolean {
  if (boneco === null || !comBoneco.value) return false
  return surpresa === null || PRIORIDADE.indexOf(nome) <= PRIORIDADE.indexOf(surpresa.nome)
}

function comecar(nova: SurpresaEmCurso): boolean {
  if (!podeComecar(nova.nome)) return false
  surpresa = nova
  gestos.gesto = null
  gestos.paraQuemVe = false
  return true
}

function poseAtiva(): PoseDaSurpresa | null {
  if (surpresa === null) return null
  const t = caminhada.tempo
  let pose: PoseDaSurpresa | null = null
  for (const etapa of surpresa.etapas) if (etapa.de <= t) pose = etapa.pose
  return pose
}

function rostoDaSurpresa(emCurso: SurpresaEmCurso): Expressao | null {
  const pose = poseAtiva()
  return (pose === null ? null : SURPRESAS.poses[pose].rosto) ?? emCurso.rosto
}

function rumoDaSurpresa(olhar: OlharDaSurpresa): { deLado: number; paraCima: number } {
  if (olhar.para === 'quem_ve') return rumoAQuemVe()
  if (olhar.para === 'ponto') return rumoAoPonto(olhar.ponto)
  return { deLado: 0, paraCima: 0 }
}

/** Acaba a surpresa que passou da hora, leva cada pose em direção à da etapa de agora e diz quantos metros ele está no ar. */
function seguirASurpresa(segundos: number): number {
  const t = caminhada.tempo
  if (surpresa !== null && t >= surpresa.ate) {
    const { depois } = surpresa
    surpresa = null
    depois?.()
  }
  const ativa = poseAtiva()
  const rapidezDaAtiva = ativa === null ? 0 : 1 / SURPRESAS.poses[ativa].entrada
  for (const nome of POSES_DAS_SURPRESAS) {
    const alvo = nome === ativa ? 1 : 0
    /* Trocando de uma pose para outra, a que sai cai no ritmo em que a nova entra: os pesos somam 1 o tempo todo. */
    const rapidez = ativa === null ? 1 / SURPRESAS.poses[nome].entrada : rapidezDaAtiva
    pesosDasPoses[nome] += (alvo - pesosDasPoses[nome]) * Math.min(1, segundos * rapidez)
    if (Math.abs(alvo - pesosDasPoses[nome]) < 1e-3) pesosDasPoses[nome] = alvo
  }
  if (surpresa === null || surpresa.pulo === null) return 0
  return alturaDoPulo(surpresa.pulo.pulo, t - surpresa.pulo.de)
}

/** Quem agacha ou pula perto e à vista dele o vê repetir o gesto; na vez `vezes_ate_cansar` seguida, ele se cansa. */
function imitar(gesto: 'agachar' | 'pular'): void {
  const regra = SURPRESAS.imitar
  const c = caminhada
  if (!podeComecar('imitar')) return
  if (Math.hypot(olho.x - c.x, olho.y - c.y) > regra.distancia) return
  if (Math.abs(anguloAte(c.rumo + gestos.olharDeLado, [c.x, c.y], [olho.x, olho.y])) > THREE.MathUtils.degToRad(regra.campo_de_visao) / 2) return
  const t = c.tempo
  if (t - imitacoes.ultima > regra.esquecer) imitacoes.vezes = 0
  imitacoes.vezes += 1
  imitacoes.ultima = t
  const olhar: OlharDaSurpresa = { para: 'quem_ve' }
  if (imitacoes.vezes >= regra.vezes_ate_cansar) {
    imitacoes.vezes = 0
    const pose: PoseDaSurpresa = Math.random() < regra.chance_de_cruzar ? 'bracos_cruzados' : 'balancar_cabeca'
    comecar({ nome: 'cansado', ate: t + regra.cansado, etapas: [{ pose, de: t }], olhar, virar: true, rosto: null, pulo: null, depois: null })
    return
  }
  const de = t + regra.atraso
  const pulo = gesto === 'pular' ? { de, pulo: regra.pulo } : null
  comecar({
    nome: 'imitar', ate: de + (pulo === null ? regra.agachado : regra.pulo.segundos), etapas: [{ pose: null, de: t }, { pose: gesto, de }],
    olhar, virar: true, rosto: null, pulo, depois: null,
  })
}

/** Um clique no corpo dele (`x` e `y` de -1 a 1 na vista): acena; muitos seguidos, ele põe as mãos na cintura e vai
    para o canto mais longe de quem vê. */
function clicarNoLuiz(x: number, y: number): void {
  if (boneco === null || camera === null || !podeComecar('acenar')) return
  raio.setFromCamera(new THREE.Vector2(x, y), camera)
  if (raio.intersectObjects([boneco.quadril, boneco.tronco], true).length === 0) return
  const regra = SURPRESAS.clique
  const t = caminhada.tempo
  if (t - cliques.primeiro > regra.janela) {
    cliques.vezes = 0
    cliques.primeiro = t
  }
  cliques.vezes += 1
  const olhar: OlharDaSurpresa = { para: 'quem_ve' }
  if (cliques.vezes >= regra.cliques_ate_irritar) {
    cliques.vezes = 0
    const irParaLonge = (): void => {
      caminhada.alvo = cantoMaisLonge(props.sala, BONECO.margem, [olho.x, olho.y])
      caminhada.pausa = 0
    }
    comecar({ nome: 'irritado', ate: t + regra.cintura, etapas: [{ pose: 'cintura', de: t }], olhar, virar: true, rosto: null, pulo: null, depois: irParaLonge })
    return
  }
  comecar({ nome: 'acenar', ate: t + regra.acenar, etapas: [{ pose: 'acenar', de: t }], olhar, virar: true, rosto: null, pulo: null, depois: null })
}

/** Com o vídeo tocando, a cada `segundos_entre_leituras` compara o brilho de cada parede com a média recente dela; num
    clarão, ele olha para a parede e às vezes aponta. A leitura sai da medida da luz das telas, sem desenhar nada a mais. */
function assistirAoFilme(luzes: Record<NomeDaTela, Luz>): void {
  const regra = SURPRESAS.filme
  const agora = performance.now()
  /* As medidas da luz chegam a cada 1 / `cores_por_segundo`: vale a primeira que passou de meio intervalo antes da hora. */
  if (agora - ultimaLeituraDoBrilho < 1000 * (regra.segundos_entre_leituras - 0.5 / LUZ_DA_SALA.cores_por_segundo)) return
  ultimaLeituraDoBrilho = agora
  const paredeClara = procurarClarao(memoriaDoBrilho, luzes, regra)
  if (paredeClara === null) return
  const t = caminhada.tempo
  if (t - ultimoClarao < regra.intervalo_minimo) return
  const [x, y] = meioDaParede(props.sala, paredeClara)
  const apontar = Math.random() < regra.chance_de_apontar
  const comecou = comecar({
    nome: 'assistir', ate: t + regra.olhar, etapas: [{ pose: apontar ? 'apontar' : null, de: t }],
    olhar: { para: 'ponto', ponto: [x, y, props.sala.altura / 2] }, virar: apontar, rosto: regra.rosto, pulo: null, depois: null,
  })
  if (comecou) ultimoClarao = t
}

function aoAcabarOVideo(): void {
  const t = caminhada.tempo
  comecar({ nome: 'aplauso', ate: t + SURPRESAS.aplauso.segundos, etapas: [{ pose: 'aplaudir', de: t }], olhar: { para: 'quem_ve' }, virar: true, rosto: null, pulo: null, depois: null })
}

/** Com o vídeo parado (ou só imagem) e ninguém mexendo por `espera` segundos, ele senta e cochila. */
function talvezCochilar(): void {
  const tocandoAgora = props.video === true && filme.value !== null && !filme.value.paused && props.fluxoParado !== true
  if (surpresa !== null || tocandoAgora) return
  if (performance.now() - ultimoMovimento < SURPRESAS.cochilo.espera * 1000) return
  const t = caminhada.tempo
  comecar({
    nome: 'cochilo', ate: Infinity, etapas: [{ pose: 'sentar', de: t }, { pose: 'cochilar', de: t + SURPRESAS.cochilo.sentar }],
    olhar: { para: 'frente' }, virar: false, rosto: null, pulo: null, depois: null,
  })
}

/** Qualquer tecla, mouse ou toque: conta como movimento e, se ele cochila, o acorda num susto, e ele volta a andar. */
function aoMexer(): void {
  ultimoMovimento = performance.now()
  if (surpresa?.nome !== 'cochilo') return
  const t = caminhada.tempo
  const voltarAAndar = (): void => {
    caminhada.pausa = 0
    caminhada.alvo = sortearOAlvo()
  }
  comecar({
    nome: 'susto', ate: t + SURPRESAS.cochilo.susto, etapas: [{ pose: 'susto', de: t }], olhar: { para: 'quem_ve' }, virar: false, rosto: null,
    pulo: { de: t, pulo: SURPRESAS.cochilo.pulinho }, depois: voltarAAndar,
  })
}

/** As frestas da porta, sempre à vista: escurecem a projeção, como na sala. */
function montarFrestas(): THREE.LineSegments {
  const geometria = new THREE.BufferGeometry().setFromPoints(segmentosDaPorta(props.sala).flat().map(noThree))
  return new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: LUZ_DA_SALA.porta }))
}

/** A luz de cada tela que está acesa na sala e a da última medida, para onde ela vai em `tempo_da_luz`. */
let luzAcesa: Record<NomeDaTela, Luz> | null = null
let luzMedida: Record<NomeDaTela, Luz> | null = null
/** A mesma coisa para os pedaços das paredes que iluminam o teto. */
let pedacosAcesos: Luz[] = []
let pedacosMedidos: Luz[] = []
/** E para a imagem de cada projetor, que dá a cor do feixe dele. */
let feixesAcesos: Luz[] = []
let feixesMedidos: Luz[] = []
let medindo = false

/** Mede a luz de cada tela na imagem dada. A primeira medida acende a sala na hora; as seguintes, aos poucos. */
function medirALuz(fonte: CanvasImageSource): void {
  if (pincel === null) return
  pincel.drawImage(fonte, 0, 0, amostra.width, amostra.height)
  const { data } = pincel.getImageData(0, 0, amostra.width, amostra.height)
  /* A luz que sai de cada tela é a da fita vezes o brilho dela, como a tela aparece na vista. */
  const brilhos = Object.fromEntries(telasEm3D(props.sala, props.ordem, props.piso).map((tela) => [tela.tela, brilhoDaTela(tela, LUZ_DA_SALA.projetores)])) as Record<NomeDaTela, number>
  const vezes = ([r, g, b]: Luz, k: number): Luz => [r * k, g * k, b * k]
  const naFita = luzDasTelas(data, amostra.width, amostra.height, props.sala, props.ordem, props.piso)
  luzMedida = Object.fromEntries(ORDEM_DAS_LUZES.map((nome) => [nome, vezes(naFita[nome], brilhos[nome])])) as Record<NomeDaTela, Luz>
  if (props.video && filme.value !== null && !filme.value.paused) assistirAoFilme(luzMedida)
  pedacosMedidos = luzDosPedacos(data, amostra.width, amostra.height, props.sala, props.ordem, props.piso, pedacosNoTeto).map((luz, k) => vezes(luz, brilhos[pedacosNoTeto[k]!.parede]))
  feixesMedidos = luzDosRetangulos(data, amostra.width, amostra.height, feixesDaSala.map((feixe) => feixe.naFita)).map((luz, k) => vezes(luz, brilhos[feixesDaSala[k]!.tela]))
  if (luzAcesa === null || !props.video) acender(luzMedida, pedacosMedidos, feixesMedidos)
  pedirDesenho()
}

/* No vídeo, a cópia pequena do quadro sai pelo navegador fora do desenho (`createImageBitmap`), e a vista não espera
   por ela. */
function medirOVideo(video: HTMLVideoElement): void {
  if (medindo) return
  medindo = true
  createImageBitmap(video, { resizeWidth: amostra.width, resizeHeight: amostra.height })
    .then((copia) => { medirALuz(copia); copia.close() })
    .finally(() => { medindo = false })
}

/** Leva a luz acesa em direção à medida; diz se ela mudou. */
function aproximarALuz(segundos: number): boolean {
  if (luzAcesa === null || luzMedida === null) return false
  const passo = Math.min(1, segundos / LUZ_DA_SALA.tempo_da_luz)
  let mudou = false
  const aproximar = (de: Luz, para: Luz): Luz => {
    const nova: Luz = [de[0] + (para[0] - de[0]) * passo, de[1] + (para[1] - de[1]) * passo, de[2] + (para[2] - de[2]) * passo]
    const falta = Math.abs(para[0] - nova[0]) + Math.abs(para[1] - nova[1]) + Math.abs(para[2] - nova[2])
    const final = falta < 1e-4 ? para : nova
    if (final[0] !== de[0] || final[1] !== de[1] || final[2] !== de[2]) mudou = true
    return final
  }
  const proxima = { ...luzAcesa }
  for (const nome of ORDEM_DAS_LUZES) proxima[nome] = aproximar(luzAcesa[nome], luzMedida[nome])
  const proximosPedacos = pedacosMedidos.map((para, k) => aproximar(pedacosAcesos[k] ?? para, para))
  const proximosFeixes = feixesMedidos.map((para, k) => aproximar(feixesAcesos[k] ?? para, para))
  if (mudou) acender(proxima, proximosPedacos, proximosFeixes)
  return mudou
}

/** Acende a sala com a luz de cada tela: o teto, as peças, a luz entre as telas e a luz média, que os olhos seguem. */
function acender(daProjecao: Record<NomeDaTela, Luz>, pedacosDaProjecao: Luz[], dosFeixes: Luz[]): void {
  luzAcesa = daProjecao
  pedacosAcesos = pedacosDaProjecao
  feixesAcesos = dosFeixes
  /* Com as luzes do teto acesas, cada tela devolve também a luz delas. */
  const dasTelas = Object.fromEntries(ORDEM_DAS_LUZES.map((nome) => [nome, comAsLuminarias(daProjecao[nome], luminariasNasTelas[nome])])) as Record<NomeDaTela, Luz>
  const dosPedacos = pedacosDaProjecao.map((luz, k) => comAsLuminarias(luz, luminariasNosPedacos[k] ?? 0))
  dosPedacos.forEach((luz, k) => uniformes.luzDosPedacos.value[k]?.set(...luz))
  dosFeixes.forEach((luz, k) => coresDosFeixes[k]?.set(...luz))
  if (teto === null) return
  ORDEM_DAS_LUZES.forEach((nome, i) => uniformes.luzes.value[i]?.set(...dasTelas[nome]))
  luminancia = luminanciaDaSala(dasTelas, props.sala)
  const media = ORDEM_DAS_LUZES.map((nome) => dasTelas[nome])
  const canal = (c: 0 | 1 | 2): number => media.reduce((soma, luz) => soma + luz[c], 0) / media.length
  acenderAsPecas([canal(0), canal(1), canal(2)], dasTelas)
  const luzes = luzNoTeto(dosPedacos, dasTelas.piso, fatoresNoTeto, LUZ_DA_SALA)
  const cores = teto.geometry.getAttribute('color')
  luzes.forEach(([vermelho, verde, azul], i) => cores.setXYZ(i, vermelho, verde, azul))
  cores.needsUpdate = true
}

function montarLinhas(): THREE.LineSegments {
  const segmentos = [...segmentosDasArestas(props.sala), ...segmentosDaPorta(props.sala)]
  const geometria = new THREE.BufferGeometry().setFromPoints(segmentos.flat().map(noThree))
  const linha = new THREE.LineSegments(geometria, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }))
  linha.visible = props.linhas
  return linha
}

function descartar(objeto: THREE.Object3D | null): void {
  if (objeto === null) return
  cena?.remove(objeto)
  objeto.traverse((parte) => {
    if (parte instanceof THREE.Mesh || parte instanceof THREE.LineSegments) parte.geometry.dispose()
    if (parte instanceof THREE.LineSegments) (parte.material as THREE.Material).dispose()
  })
}

function luzDaImagemAtual(): void {
  const imagem = material.map?.image as CanvasImageSource | undefined
  if (imagem !== undefined) medirALuz(imagem)
}

function montarASala(): void {
  if (cena === null) return
  descartar(telas)
  descartar(linhas)
  descartar(frestas)
  descartar(teto)
  descartar(pecas)
  descartar(feixes)
  pecas = montarPecas()
  feixes = montarFeixes()
  uniformes.metade.value.set(props.sala.largura / 2, props.sala.comprimento / 2)
  uniformes.altura.value = props.sala.altura
  uniformes.equirretangular.value = props.equirretangular ? 1 : 0
  uniformes.olhoDaSala.value = props.sala.olho
  telas = montarTelas()
  linhas = montarLinhas()
  frestas = montarFrestas()
  teto = montarTeto()
  medirAsLuminariasNasTelas()
  cena.add(telas, linhas, frestas, teto, pecas, feixes)
  if (!props.video) luzDaImagemAtual()
  else if (luzAcesa !== null) acender(luzAcesa, pedacosAcesos, feixesAcesos)
  manterDentro()
  pedirDesenho()
}

function usarATextura(textura: THREE.Texture): void {
  textura.colorSpace = THREE.SRGBColorSpace
  textura.anisotropy = modoLeve.value ? 1 : (renderizador?.capabilities.getMaxAnisotropy() ?? 1)
  /* Com os mipmaps, o piso e as paredes vistas de viés ficam nítidos, sem cintilar. O vídeo fica sem eles: a placa
     teria de refazê-los a cada quadro dele. */
  const imagem = !(textura instanceof THREE.VideoTexture)
  textura.generateMipmaps = imagem
  textura.minFilter = imagem ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  material.map?.dispose()
  material.map = textura
  uniformesDoCorpo.fitaNoCorpo.value = textura
  fitaDoVideo.value = imagem ? 0 : 1
  material.needsUpdate = true
  pedirDesenho()
}

async function carregarAFita(): Promise<void> {
  const meu = ++pedido
  erro.value = null
  if (props.video) {
    if (filme.value === null) throw new Error('A vista Sala em vídeo montou sem o vídeo.')
    usarATextura(new THREE.VideoTexture(filme.value))
    seguirOsQuadrosDoVideo(filme.value)
    return
  }
  try {
    const textura = await new THREE.TextureLoader().loadAsync(props.fita)
    if (meu !== pedido) { textura.dispose(); return }
    usarATextura(textura)
    luzDaImagemAtual()
  } catch (falha) {
    erro.value = `A fita desta parada não abriu: ${falha instanceof Error ? falha.message : String(falha)}`
  }
}

/* ---- o vídeo da prévia ---- */

const filme = ref<HTMLVideoElement | null>(null)
/* O vídeo da fita (MP4 ou HLS) entra pelo useFonteDoVideo; o fluxo ao vivo vai no srcObject. */
useFonteDoVideo(filme, computed<string | undefined>(() => (props.video === true && props.fluxo === undefined ? props.fita : undefined)))
const tocando = ref<boolean>(false)
/** Se o som do vídeo está desligado: começa ligado e vale de um quadro para o outro enquanto a vista está aberta. */
const semSom = ref<boolean>(false)
/** O volume do vídeo, de 0 a 1: parte do que o navegador dá ao vídeo e vale enquanto a vista está aberta. */
const volume = ref<number>(1)
/** Se o navegador deixa a página mudar o volume: o do iPhone não deixa (o volume é o dos botões do aparelho), e a barra
    some, ficando só o botão do som. */
const volumeMuda = ((): boolean => {
  const teste = document.createElement('video')
  teste.volume = 0.5
  return teste.volume === 0.5
})()
watch(volume, (v) => { if (filme.value !== null) filme.value.volume = v })
const segundo = ref<number>(0)
const duracao = ref<number>(0)

function irAoInicio(): void {
  if (filme.value === null) return
  volume.value = filme.value.volume
  duracao.value = filme.value.duration
  if (props.inicio !== undefined) filme.value.currentTime = props.inicio
}

function aoAndarOVideo(): void {
  if (filme.value === null) return
  segundo.value = filme.value.currentTime
  emit('tempo', filme.value.currentTime)
}

/** Cada quadro novo do vídeo pede um desenho, enquanto a vista estiver aberta. */
function seguirOsQuadrosDoVideo(video: HTMLVideoElement): void {
  video.requestVideoFrameCallback(() => {
    if (filme.value !== video) return
    pedirDesenho()
    seguirOsQuadrosDoVideo(video)
  })
}

/** O vídeo parado mostra outro quadro (abriu ou foi levado a outro segundo): mede a luz dele e desenha de novo. */
function aoMudarOQuadro(): void {
  memoriaDoBrilho.media = null
  if (filme.value !== null) medirOVideo(filme.value)
  pedirDesenho()
}

function tocarOuPausar(): void {
  const aberto = filme.value
  if (aberto === null) return
  if (aberto.paused) void aberto.play()
  else aberto.pause()
}

function irAoSegundo(evento: Event): void {
  if (filme.value === null || !(evento.target instanceof HTMLInputElement)) return
  filme.value.currentTime = Number(evento.target.value)
}

function saltarSegundos(delta: number): void {
  const aberto = filme.value
  if (aberto === null) return
  const limite = Number.isFinite(aberto.duration) ? aberto.duration : duracao.value
  aberto.currentTime = THREE.MathUtils.clamp(aberto.currentTime + delta, 0, Math.max(0, limite))
}

function emSegundos(valor: number): string {
  return `${valor.toFixed(1).replace('.', ',')}s`
}

function manterDentro(): void {
  const [limiteX, limiteY] = limiteDoOlho(props.sala, COMO_ANDAR.margem)
  olho.x = THREE.MathUtils.clamp(olho.x, -limiteX, limiteX)
  olho.y = THREE.MathUtils.clamp(olho.y, -limiteY, limiteY)
}

/** Com o boneco na sala, quem vê não entra nele: fica a `espaco` metros dele, empurrado para fora na mesma direção. */
function afastarDoBoneco(): void {
  if (!comBoneco.value) return
  const [dx, dy] = [olho.x - caminhada.x, olho.y - caminhada.y]
  const distancia = Math.hypot(dx, dy)
  if (distancia >= BONECO.espaco) return
  const [ux, uy] = distancia < 1e-6 ? [Math.cos(olho.rumo + Math.PI), Math.sin(olho.rumo + Math.PI)] : [dx / distancia, dy / distancia]
  olho.x = caminhada.x + ux * BONECO.espaco
  olho.y = caminhada.y + uy * BONECO.espaco
  manterDentro()
}

/** A velocidade do olho no chão, em metros por segundo, e quanto ele já andou (para o balanço da cabeça). */
let [velocidadeX, velocidadeY] = [0, 0]
let andado = 0

/** Anda para `frente` e para o `lado` pedidos (de -1 a 1, o lado positivo à direita): a velocidade chega à pedida, e
    volta a zero quando nada é pedido, no tempo da inércia. A parede para o passo. */
function andar(frente: number, lado: number, segundos: number, rapido: boolean): void {
  const cheia = COMO_ANDAR.velocidade * (rapido ? COMO_ANDAR.rapido : 1)
  const [cosseno, seno] = [Math.cos(olho.rumo), Math.sin(olho.rumo)]
  const [alvoX, alvoY] = [(cosseno * frente + seno * lado) * cheia, (seno * frente - cosseno * lado) * cheia]
  const mistura = Math.min(1, segundos / COMO_ANDAR.inercia)
  velocidadeX += (alvoX - velocidadeX) * mistura
  velocidadeY += (alvoY - velocidadeY) * mistura
  if (Math.hypot(alvoX - velocidadeX, alvoY - velocidadeY) < 1e-3) [velocidadeX, velocidadeY] = [alvoX, alvoY]
  const [antesX, antesY] = [olho.x, olho.y]
  olho.x += velocidadeX * segundos
  olho.y += velocidadeY * segundos
  manterDentro()
  afastarDoBoneco()
  if (olho.x !== antesX + velocidadeX * segundos) velocidadeX = 0
  if (olho.y !== antesY + velocidadeY * segundos) velocidadeY = 0
  andado += Math.hypot(olho.x - antesX, olho.y - antesY)
}

/** O sobe e desce da cabeça: um passo a cada `comprimento_do_passo` andado, mais forte quanto mais perto da velocidade. */
function balanco(): number {
  const forca = Math.min(1, Math.hypot(velocidadeX, velocidadeY) / COMO_ANDAR.velocidade)
  const fase = (andado / COMO_ANDAR.balanco.comprimento_do_passo) * 2 * Math.PI
  return COMO_ANDAR.balanco.altura * forca * (1 - Math.cos(fase)) / 2
}

/** A abertura da vista, para a barra do zoom; quem a muda é sempre `mudarOCampo`. */
const campo = ref<number>(olho.campo)

function mudarOCampo(graus: number): void {
  olho.campo = THREE.MathUtils.clamp(olho.campo + graus, COMO_ANDAR.campo_minimo, COMO_ANDAR.campo_maximo)
  campo.value = olho.campo
  if (camera === null) return
  camera.fov = olho.campo
  camera.updateProjectionMatrix()
}

/* A pinça no trackpad do Mac chega ao navegador como rolagem com o Ctrl apertado: ela muda o zoom. A rolagem comum
   continua rolando a página. */
function aoPincar(evento: WheelEvent): void {
  if (!evento.ctrlKey) return
  evento.preventDefault()
  mudarOCampo(evento.deltaY * COMO_ANDAR.campo_por_pinca)
}

/* ---- o pulo ---- */

/** Quanto o olho está acima da altura dele, em metros, e a que velocidade sobe (negativa ao cair). */
let subida = 0
let velocidadeDaSubida = 0

function pular(): void {
  if (subida > 0) return
  velocidadeDaSubida = Math.sqrt(2 * COMO_ANDAR.gravidade * COMO_ANDAR.pulo)
}

/** O olho não passa do teto: para a uma margem abaixo dele e começa a cair. */
function subirOuCair(segundos: number): void {
  if (subida === 0 && velocidadeDaSubida === 0) return
  velocidadeDaSubida -= COMO_ANDAR.gravidade * segundos
  subida += velocidadeDaSubida * segundos
  const teto = Math.max(0, props.sala.altura - COMO_ANDAR.margem - props.sala.olho)
  if (subida > teto) { subida = teto; velocidadeDaSubida = Math.min(0, velocidadeDaSubida) }
  if (subida <= 0) { subida = 0; velocidadeDaSubida = 0 }
}

function girar(rumo: number, inclinacao: number): void {
  if (comGiroscopio.value) {
    desvioDoRumo = (desvioDoRumo ?? 0) + rumo
    return
  }
  olho.rumo += rumo
  olho.inclinacao = THREE.MathUtils.clamp(olho.inclinacao + inclinacao, -LIMITE_DA_INCLINACAO, LIMITE_DA_INCLINACAO)
}

/* ---- agachar ---- */

/** Quanto se está agachado, de 0 (de pé) a 1 (agachado de todo): vai a 1 com o C apertado e volta a 0 ao soltar. */
let agachado = 0

function agachar(segundos: number): boolean {
  const alvo = apertada('KeyC') ? 1 : 0
  if (agachado === alvo) return false
  const passo = segundos / COMO_ANDAR.agachar.segundos
  agachado = alvo > agachado ? Math.min(alvo, agachado + passo) : Math.max(alvo, agachado - passo)
  return true
}

function posicionarACamera(): void {
  if (camera === null) return
  const altura = props.sala.olho + subida - balanco() - COMO_ANDAR.agachar.descida * agachado
  uniformes.corpo.value.set(olho.x, olho.y, subida, altura + LUZ_DA_SALA.sombra.acima_do_olho)
  /* A cabeça gira no pescoço, que fica atrás e abaixo do olho: olhando para baixo, o olho vai para a frente e desce, e o
     corpo aparece em pé embaixo dele, não inclinado. */
  const [atras, acima] = [CORPO_DE_QUEM_VE.atras_do_olho, CORPO_DE_QUEM_VE.olho_acima_do_pescoco]
  const [senoI, cosseno] = [Math.sin(olho.inclinacao), Math.cos(olho.inclinacao)]
  const [aFrente, aCima] = [atras * cosseno - acima * senoI - atras, atras * senoI + acima * cosseno - acima]
  const [x, y] = [olho.x + Math.cos(olho.rumo) * aFrente, olho.y + Math.sin(olho.rumo) * aFrente]
  const posicao: Ponto = [x, y, altura + aCima]
  const alvo: Ponto = [x + cosseno * Math.cos(olho.rumo), y + cosseno * Math.sin(olho.rumo), altura + aCima + senoI]
  camera.position.copy(noThree(posicao))
  camera.lookAt(noThree(alvo))
  if (nosOculos.value) camera.rotateZ(rolagem)
  parede.value = paredeOlhada(props.sala, olho.x, olho.y, olho.rumo)
}

/* ---- teclado e cursor preso ---- */

const andando = ref<boolean>(false)

function comecarAAndar(): void {
  if (renderizador === null) return
  andando.value = true
  salaAndando.value = true
  renderizador.domElement.requestPointerLock()?.catch(() => { /* sem cursor preso: olha-se arrastando */ })
}

/* O Safari e o Chrome do iPhone não têm a mira: lá `pointerLockElement` e `exitPointerLock` nem existem, e comparar com
   null tomava a página por presa ao cursor. */
function comMira(): boolean {
  return 'exitPointerLock' in document && document.pointerLockElement !== null && document.pointerLockElement !== undefined
}

function pararDeAndar(): void {
  andando.value = false
  salaAndando.value = false
  apertadas.clear()
  if (comMira()) void document.exitPointerLock()
}

function aoMudarOCursor(): void {
  if (andando.value && !comMira()) pararDeAndar()
}

/* As teclas de andar valem com ou sem a mira, fora de campo de texto, sem Ctrl, Cmd ou Alt e sem galeria aberta; soltar
   uma tecla sempre a tira das apertadas, para nenhuma ficar presa. */
function aoTeclar(evento: KeyboardEvent): void {
  if (evento.type === 'keyup') {
    apertadas.delete(evento.code)
    return
  }
  if (andando.value && evento.code === 'Escape') return pararDeAndar()
  if (!TECLAS.has(evento.code) && !(andando.value && SETAS.has(evento.code))) return
  if (evento.ctrlKey || evento.metaKey || evento.altKey || galeriasAbertas.value > 0) return
  const alvo = evento.target
  if (alvo instanceof HTMLElement && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return
  if (evento.code === 'Enter' && alvo instanceof HTMLElement && ['BUTTON', 'A'].includes(alvo.tagName)) return
  evento.preventDefault()
  if (evento.code === 'Enter') {
    if (!evento.repeat) pularComOGesto()
    return
  }
  if (evento.code === 'KeyC' && !apertada('KeyC')) imitar('agachar')
  if (evento.code === 'KeyB') {
    if (!evento.repeat) alternarOBoneco()
    return
  }
  if (evento.code === 'KeyU') {
    if (!evento.repeat) alternarAsLuzesDoTeto()
    return
  }
  if (evento.code === 'KeyL') {
    if (!evento.repeat) alternarModoLeve()
    return
  }
  apertadas.add(evento.code)
}

/** O pulo do Enter e do botão do controle: só do chão, e o Luiz imita. */
function pularComOGesto(): void {
  if (subida !== 0) return
  pular()
  imitar('pular')
}

/** Se a tecla está apertada no teclado ou segurada pelo botão do controle que faz o mesmo. */
function apertada(codigo: string): boolean {
  return apertadas.has(codigo) || seguradasNoControle.has(codigo)
}

function soltarAsTeclas(): void {
  apertadas.clear()
}

function eixo(mais: string[], menos: string[]): number {
  return (mais.some((k) => apertadas.has(k)) ? 1 : 0) - (menos.some((k) => apertadas.has(k)) ? 1 : 0)
}

/* ---- arrasto: mouse e dedos ---- */

/** Um dedo ou o mouse apertado: `arrastado` soma os pixels andados desde que apertou, para saber se foi um clique. */
interface Dedo { alavanca: boolean; inicio: [number, number]; ultimo: [number, number]; arrastado: number }
const dedos = new Map<number, Dedo>()

function aoApertar(evento: PointerEvent): void {
  if (caixa.value === null) return
  const quadroDaCaixa = caixa.value.getBoundingClientRect()
  const alavanca = evento.pointerType === 'touch' && !nosOculos.value && !dedoNaAlavanca() && evento.clientX - quadroDaCaixa.left < quadroDaCaixa.width * ALAVANCA.parte_da_tela
  dedos.set(evento.pointerId, { alavanca, inicio: [evento.clientX, evento.clientY], ultimo: [evento.clientX, evento.clientY], arrastado: 0 })
  ;(evento.target as Element).setPointerCapture(evento.pointerId)
  if (alavanca) mostrarAAlavanca()
}

function dedoNaAlavanca(): Dedo | undefined {
  return [...dedos.values()].find((dedo) => dedo.alavanca)
}

/** Onde a alavanca aparece na vista, em pixels a partir do canto de cima à esquerda dela: o lugar em que o dedo
    encostou e o deslocamento do botão, que para na borda do círculo. */
const alavancaNaTela = ref<{ x: number; y: number; dx: number; dy: number } | null>(null)

function mostrarAAlavanca(): void {
  const dedo = dedoNaAlavanca()
  if (dedo === undefined || caixa.value === null) {
    alavancaNaTela.value = null
    return
  }
  const quadroDaCaixa = caixa.value.getBoundingClientRect()
  const [frente, lado] = pedidoDaAlavanca()
  const raio = ALAVANCA.pixels_ate_a_velocidade_cheia
  alavancaNaTela.value = { x: dedo.inicio[0] - quadroDaCaixa.left, y: dedo.inicio[1] - quadroDaCaixa.top, dx: lado * raio, dy: -frente * raio }
}

function aoMover(evento: PointerEvent): void {
  if (andando.value && comMira()) {
    for (const apertado of dedos.values()) apertado.arrastado += Math.abs(evento.movementX) + Math.abs(evento.movementY)
    girar(-evento.movementX * COMO_ANDAR.sensibilidade, -evento.movementY * COMO_ANDAR.sensibilidade)
    return
  }
  const dedo = dedos.get(evento.pointerId)
  if (dedo === undefined) return
  dedo.arrastado += distancia(dedo.ultimo, [evento.clientX, evento.clientY])
  /* Nos óculos, o dedo não anda nem olha: o olhar é do giroscópio, e um toque sai. */
  if (nosOculos.value) {
    dedo.ultimo = [evento.clientX, evento.clientY]
    return
  }
  const olhando = [...dedos.values()].filter((d) => !d.alavanca)
  if (!dedo.alavanca && olhando.length === 2) {
    pincarComDoisDedos(olhando, dedo, [evento.clientX, evento.clientY])
    return
  }
  if (!dedo.alavanca) girar((evento.clientX - dedo.ultimo[0]) * COMO_ANDAR.sensibilidade, (evento.clientY - dedo.ultimo[1]) * COMO_ANDAR.sensibilidade)
  dedo.ultimo = [evento.clientX, evento.clientY]
  if (dedo.alavanca) mostrarAAlavanca()
}

function distancia([ax, ay]: [number, number], [bx, by]: [number, number]): number {
  return Math.hypot(ax - bx, ay - by)
}

/** Dois dedos fora da alavanca: afastar aproxima (menos abertura), juntar afasta. */
function pincarComDoisDedos(olhando: Dedo[], movido: Dedo, agora: [number, number]): void {
  const outro = olhando.find((d) => d !== movido)
  if (outro === undefined) return
  const antes = distancia(movido.ultimo, outro.ultimo)
  movido.ultimo = agora
  const depois = distancia(agora, outro.ultimo)
  if (antes === 0 || depois === 0) return
  mudarOCampo(olho.campo * (antes / depois) - olho.campo)
}

function aoSoltar(evento: PointerEvent): void {
  const dedo = dedos.get(evento.pointerId)
  dedos.delete(evento.pointerId)
  if (dedo?.alavanca === true) mostrarAAlavanca()
  if (evento.type !== 'pointerup' || evento.button !== 0 || dedo === undefined || dedo.arrastado > SURPRESAS.clique.arrasto_maximo || renderizador === null) return
  if (nosOculos.value) return sairDosOculos()
  /* Com a mira, o clique é no meio da vista; sem ela, onde o cursor está. */
  if (comMira()) return clicarNoLuiz(0, 0)
  const quadroDaTela = renderizador.domElement.getBoundingClientRect()
  clicarNoLuiz((evento.clientX - quadroDaTela.left) / quadroDaTela.width * 2 - 1, 1 - (evento.clientY - quadroDaTela.top) / quadroDaTela.height * 2)
}

/** A alavanca de toque: quanto o dedo se afastou do ponto onde encostou, até a velocidade cheia; [0, 0] sem dedo nela. */
function pedidoDaAlavanca(): [number, number] {
  for (const dedo of dedos.values()) {
    if (!dedo.alavanca) continue
    const cheia = ALAVANCA.pixels_ate_a_velocidade_cheia
    const [frente, lado] = [(dedo.inicio[1] - dedo.ultimo[1]) / cheia, (dedo.ultimo[0] - dedo.inicio[0]) / cheia]
    /* O pedido para na borda do círculo, e não num quadrado: na diagonal, a velocidade não passa da cheia. */
    const tamanho = Math.max(1, Math.hypot(frente, lado))
    return [frente / tamanho, lado / tamanho]
  }
  return [0, 0]
}

/* ---- quadro a quadro ----
   A vista só desenha quando algo muda: o olho, um quadro novo do vídeo, a luz ou os olhos se acostumando, ou um pedido
   (`pedirDesenho`) de quem mexeu na cena. Parada, ela não gasta a placa. */

let precisaDesenhar = true
let ultimoOlho = ''

function pedirDesenho(): void {
  precisaDesenhar = true
}

/** Anda e gira pelo teclado e pelo dedo, pula, agacha e põe a câmera no olho: fora do RV. */
function andarNaTela(segundos: number): void {
  const [frenteDoDedo, ladoDoDedo] = pedidoDaAlavanca()
  const rapido = apertada('ShiftLeft') || apertada('ShiftRight')
  const frente = THREE.MathUtils.clamp(eixo(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + frenteDoDedo + pedidoDoControle.frente, -1, 1)
  const lado = THREE.MathUtils.clamp(eixo(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + ladoDoDedo + pedidoDoControle.lado, -1, 1)
  const giro = eixo(['KeyQ'], ['KeyE'])
  if (giro !== 0) girar(giro * THREE.MathUtils.degToRad(COMO_ANDAR.giro) * segundos, 0)
  const olharPorSegundo = THREE.MathUtils.degToRad(CONTROLE.olhar_graus_por_segundo) * segundos
  if (pedidoDoControle.giro !== 0 || pedidoDoControle.inclinacao !== 0) girar(pedidoDoControle.giro * olharPorSegundo, pedidoDoControle.inclinacao * olharPorSegundo)
  if (pedidoDoControle.zoom !== 0) mudarOCampo(pedidoDoControle.zoom * CONTROLE.zoom.graus_por_segundo * segundos)
  andar(frente, lado, segundos, rapido)
  subirOuCair(segundos)
  if (agachar(segundos)) precisaDesenhar = true
}

function desenhar(): void {
  const agora = performance.now()
  const segundos = Math.min((agora - antes) / 1000, 0.1)
  antes = agora
  if (controlesLigados.size > 0) lerOControle()
  if (noRV.value) {
    lerOsBotoesDoRV()
    andarNoRV(segundos)
  }
  else andarNaTela(segundos)
  andarOBoneco(segundos)
  moverOCorpoDeQuemVe(segundos)
  if (noRV.value) levarOsBracosAsMaos()
  if (!noRV.value) posicionarACamera()
  const luzMudou = aproximarALuz(segundos)
  let ofuscouOutroTanto = false
  if (modoLeve.value) luzDoOfuscamento = 0
  else ofuscouOutroTanto = medirOfuscamento()
  const olhosMudaram = adaptarOsOlhos(segundos)
  const tocando = props.video && filme.value !== null && !filme.value.paused
  if (tocando && filme.value !== null && filme.value.readyState >= 2 && agora - ultimaMedida > 1000 / LUZ_DA_SALA.cores_por_segundo) {
    ultimaMedida = agora
    medirOVideo(filme.value)
  }
  if (cena === null || camera === null || renderizador === null) return
  /* Os óculos pedem um quadro a cada vez, mesmo sem nada mudar; e, com a página sem quadros dela, o vídeo só avisa o
     quadro novo pelo desenho. */
  if (noRV.value) {
    if (tocando && material.map instanceof THREE.VideoTexture) material.map.needsUpdate = true
    renderizador.render(cena, camera)
    return
  }
  if (nosOculos.value) {
    acertarOsOlhosDosOculos()
    renderizador.render(cena, olhosDosOculos)
    return
  }
  const estadoDoOlho = `${camera.position.toArray().join()}|${camera.quaternion.toArray().join()}|${camera.fov}`
  const olhoMudou = estadoDoOlho !== ultimoOlho
  if (olhoMudou) guardarOlho(chaveDoOlho, agora)
  if (!(precisaDesenhar || luzMudou || olhosMudaram || olhoMudou || ofuscouOutroTanto)) return
  precisaDesenhar = false
  ultimoOlho = estadoDoOlho
  renderizador.render(cena, camera)
}

function ajustarTamanho(): void {
  if (caixa.value === null || renderizador === null || camera === null) return
  /* No RV, o tamanho é o dos óculos; o da página volta ao sair. */
  if (renderizador.xr.isPresenting) return
  const { clientWidth: largura, clientHeight: altura } = caixa.value
  renderizador.setSize(largura, altura)
  camera.aspect = largura / altura
  camera.updateProjectionMatrix()
  pedirDesenho()
}

function voltarAoCentro(): void {
  Object.assign(olho, { x: 0, y: 0, rumo: props.rumoInicial ?? 0, inclinacao: 0 })
  desvioDoRumo = null
  /* No RV, a cabeça manda no olhar: volta-se ao centro pondo o corpo de novo em volta dela. */
  if (noRV.value) acertarNoRV = true
}

/* ---- controle de videogame ----
   Pela Gamepad API, no mapeamento padrão (`controle` no JSON). A alavanca esquerda anda e a direita olha; os gatilhos
   fazem o zoom, e os botões chamam o mesmo que as teclas. Só se lê o controle no desenho enquanto há um ligado. */

/** Os controles ligados, pelo índice do navegador. */
const controlesLigados = new Set<number>()
const comControle = ref<boolean>(false)
/** O que as alavancas e os gatilhos pedem neste quadro, já sem a zona morta. */
const pedidoDoControle = { frente: 0, lado: 0, giro: 0, inclinacao: 0, zoom: 0 }
/** As teclas que os botões de segurar (agachar e correr) seguram enquanto apertados. */
const seguradasNoControle = new Set<string>()
/** Os botões apertados no quadro anterior, por controle, para cada aperto agir uma vez só. */
const apertadosAntes = new Map<number, boolean[]>()

/** As ações de um aperto (as de segurar, agachar e correr, viram teclas seguradas). */
const NO_APERTO: Record<Exclude<AcaoDoControle, 'agachar' | 'correr'>, () => void> = {
  pular: pularComOGesto,
  luiz: alternarOBoneco,
  luzes_do_teto: alternarAsLuzesDoTeto,
  tocar_ou_pausar: tocarOuPausar,
  centro: voltarAoCentro,
  tela_cheia: () => { if (!noRV.value) alternarTelaCheia() },
}
const TECLA_SEGURADA: Record<'agachar' | 'correr', string> = { agachar: 'KeyC', correr: 'ShiftLeft' }

function ligarOControle(controle: Gamepad): void {
  if (controle.mapping !== 'standard') {
    console.info(`O controle "${controle.id}" não tem o mapeamento padrão do navegador; a vista Sala não o lê.`)
    return
  }
  controlesLigados.add(controle.index)
  comControle.value = true
}

function aoLigarOControle(evento: GamepadEvent): void {
  ligarOControle(evento.gamepad)
}

function aoDesligarOControle(evento: GamepadEvent): void {
  controlesLigados.delete(evento.gamepad.index)
  apertadosAntes.delete(evento.gamepad.index)
  comControle.value = controlesLigados.size > 0
  if (!comControle.value) {
    seguradasNoControle.clear()
    Object.assign(pedidoDoControle, { frente: 0, lado: 0, giro: 0, inclinacao: 0, zoom: 0 })
  }
}

/** Uma alavanca sem a zona morta e com a curva: de -1 a 1. */
function eixoDoControle(valor: number | undefined): number {
  const v = valor ?? 0
  if (Math.abs(v) <= CONTROLE.zona_morta) return 0
  return Math.sign(v) * ((Math.abs(v) - CONTROLE.zona_morta) / (1 - CONTROLE.zona_morta)) ** CONTROLE.curva
}

/** Lê os controles ligados: soma as alavancas e os gatilhos no pedido e aciona cada botão apertado agora. */
function lerOControle(): void {
  Object.assign(pedidoDoControle, { frente: 0, lado: 0, giro: 0, inclinacao: 0, zoom: 0 })
  seguradasNoControle.clear()
  if (galeriasAbertas.value > 0) return
  for (const controle of navigator.getGamepads()) {
    if (controle === null || !controlesLigados.has(controle.index)) continue
    const [ladoX, frenteY, olharX, olharY] = [0, 1, 2, 3].map((i) => eixoDoControle(controle.axes[i]))
    pedidoDoControle.lado += ladoX ?? 0
    pedidoDoControle.frente -= frenteY ?? 0
    pedidoDoControle.giro -= olharX ?? 0
    pedidoDoControle.inclinacao += (olharY ?? 0) * (CONTROLE.inverter_vertical ? 1 : -1)
    pedidoDoControle.zoom += (controle.buttons[CONTROLE.zoom.afastar]?.value ?? 0) - (controle.buttons[CONTROLE.zoom.aproximar]?.value ?? 0)
    const antes = apertadosAntes.get(controle.index) ?? []
    for (const acao of ACOES_DO_CONTROLE) {
      const apertado = controle.buttons[CONTROLE.botoes[acao]]?.pressed ?? false
      if (acao === 'agachar' || acao === 'correr') {
        if (apertado && acao === 'agachar' && !antes[CONTROLE.botoes[acao]] && !apertada('KeyC')) imitar('agachar')
        if (apertado) seguradasNoControle.add(TECLA_SEGURADA[acao])
      } else if (apertado && !antes[CONTROLE.botoes[acao]]) {
        NO_APERTO[acao]()
      }
    }
    apertadosAntes.set(controle.index, controle.buttons.map((botao) => botao.pressed))
  }
  const tamanho = Math.max(1, Math.hypot(pedidoDoControle.frente, pedidoDoControle.lado))
  pedidoDoControle.frente /= tamanho
  pedidoDoControle.lado /= tamanho
}

/* ---- giroscópio ----
   O aparelho diz para onde aponta; a vista olha para lá, a partir do rumo que tinha ao ligar (`desvioDoRumo`), que o
   arrasto muda. Só em tela de toque: o Chrome do computador diz ter giroscópio sem ter. */

const temGiroscopio = window.matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window
const comGiroscopio = ref<boolean>(false)
const falhaDoGiroscopio = ref<string | null>(null)
/** Quanto somar ao rumo do aparelho para dar o rumo do olho; null até o primeiro aviso do aparelho depois de ligar. */
let desvioDoRumo: number | null = null
const doAparelho = new THREE.Quaternion()
const EM_PE = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)
const giroDaTela = new THREE.Quaternion()
const frenteDoAparelho = new THREE.Vector3()

/* A conta do aparelho para a câmera é a do antigo DeviceOrientationControls do three.js: os ângulos do aparelho, a
   câmera olhando pelo fundo da tela em vez de para o chão, e o giro da tela (retrato ou paisagem). */
function aoGirarOAparelho(evento: DeviceOrientationEvent): void {
  if (evento.alpha === null || evento.beta === null || evento.gamma === null) return
  const grau = THREE.MathUtils.DEG2RAD
  doAparelho.setFromEuler(new THREE.Euler(evento.beta * grau, evento.alpha * grau, -evento.gamma * grau, 'YXZ'))
  doAparelho.multiply(EM_PE).multiply(giroDaTela.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -screen.orientation.angle * grau))
  frenteDoAparelho.set(0, 0, -1).applyQuaternion(doAparelho)
  const rumo = Math.atan2(-frenteDoAparelho.z, frenteDoAparelho.x)
  if (desvioDoRumo === null) desvioDoRumo = olho.rumo - rumo
  olho.rumo = rumo + desvioDoRumo
  olho.inclinacao = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(frenteDoAparelho.y, -1, 1)), -LIMITE_DA_INCLINACAO, LIMITE_DA_INCLINACAO)
  rolagem = new THREE.Euler().setFromQuaternion(doAparelho, 'YXZ').z
}

function ligarGiroscopio(): void {
  desvioDoRumo = null
  window.addEventListener('deviceorientation', aoGirarOAparelho)
  comGiroscopio.value = true
}

function desligarGiroscopio(): void {
  window.removeEventListener('deviceorientation', aoGirarOAparelho)
  comGiroscopio.value = false
}

/* O giroscópio só liga com um toque de quem vê: no iPhone, é nesse toque que o aparelho pede a permissão. Diz se ligou. */
async function pedirOGiroscopio(): Promise<boolean> {
  falhaDoGiroscopio.value = null
  const { requestPermission: pedirPermissao } = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
  try {
    if (pedirPermissao !== undefined && await pedirPermissao() !== 'granted') throw new Error('o aparelho não deu permissão para ler o giroscópio')
  } catch (falha) {
    falhaDoGiroscopio.value = falha instanceof Error ? falha.message : String(falha)
    return false
  }
  ligarGiroscopio()
  comOGiroscopio = true
  return true
}

async function alternarGiroscopio(): Promise<void> {
  if (!comGiroscopio.value) {
    await pedirOGiroscopio()
    return
  }
  desligarGiroscopio()
  comOGiroscopio = false
}

const nosOculos = ref<boolean>(false)
/** Se o giroscópio foi ligado pelos óculos, para desligá-lo ao sair deles. */
let giroscopioPelosOculos = false
/** Se o celular já ficou deitado nos óculos: só então pô-lo em pé sai deles. */
let jaDeitado = false
const emPe = window.matchMedia('(orientation: portrait)')
/** A trava da tela deitada, que o Chrome do Android tem e o iPhone não. */
type TravaDaTela = ScreenOrientation & { lock?: (orientacao: string) => Promise<void> }

async function entrarNosOculos(): Promise<void> {
  /* O pedido do giroscópio sai já no toque (o iPhone só o aceita ali), mas a tela dividida não espera a resposta: no
     Chrome do iPhone ela pode nunca chegar, e o toque parecia não fazer nada. Sem giroscópio, a falha aparece na vista. */
  const giroscopio = comGiroscopio.value ? null : pedirOGiroscopio()
  pararDeAndar()
  nosOculos.value = true
  jaDeitado = !emPe.matches
  if (passoDaLente !== null) passoDaLente.enabled = OCULOS_NO_CELULAR.distorcao.k1 > 0 || OCULOS_NO_CELULAR.distorcao.k2 > 0
  pedirDesenho()
  const telaCheiaPronta = entrarNaTelaCheia()
  if (giroscopio !== null && await giroscopio) giroscopioPelosOculos = true
  await telaCheiaPronta
  const trava = (screen.orientation as TravaDaTela).lock
  if (trava !== undefined) {
    /* O iPhone e o Chrome fora da tela cheia não travam a tela: quem vê deita o celular, e o aviso pede isso. */
    await trava.call(screen.orientation, 'landscape').catch((falha: unknown) => console.info('A tela não travou deitada; o aviso pede para deitar o celular.', falha))
  }
}

function sairDosOculos(): void {
  if (!nosOculos.value) return
  nosOculos.value = false
  if (passoDaLente !== null) passoDaLente.enabled = false
  rolagem = 0
  if (giroscopioPelosOculos) {
    desligarGiroscopio()
    comOGiroscopio = false
    giroscopioPelosOculos = false
  }
  if (screen.orientation !== undefined && 'unlock' in screen.orientation) screen.orientation.unlock()
  sairDaTelaCheia()
  ajustarTamanho()
  pedirDesenho()
}

/** Pôr o celular em pé depois de deitá-lo sai dos óculos. */
function aoVirarOCelular(): void {
  if (!nosOculos.value) return
  if (!emPe.matches) jaDeitado = true
  else if (jaDeitado) sairDosOculos()
}

/* ---- óculos de realidade virtual (WebXR) ----
   Nos óculos, a câmera fica dentro de um corpo (`corpoNoRV`) que leva quem vê pela sala: os óculos põem a cabeça no
   corpo, e o corpo anda com a alavanca do controle, gira com a outra e é empurrado de volta quando a cabeça passa da
   margem de uma parede. O olho (`olho`) segue a cabeça, para o Luiz, a sombra e a parede olhada. */

/** Se o navegador abre a realidade virtual; só então o botão aparece. */
const temRV = ref<boolean>(false)
const noRV = ref<boolean>(false)
const falhaDoRV = ref<string | null>(null)
const corpoNoRV = new THREE.Group()
/** Se, no próximo quadro, o corpo se acerta para a cabeça ficar no centro da sala, na altura do olho da sala. */
let acertarNoRV = false
/** Se os óculos sabem onde fica o chão de verdade (`local-floor`); sem isso, a altura sai sempre do olho da sala. */
let comChaoDeVerdade = false
const naCabeca = new THREE.Vector3()
const paraOndeOlha = new THREE.Vector3()
const noCorpo = new THREE.Vector3()

/** O rumo de uma direção do three.js, no referencial da sala: anti-horário a partir da parede A. */
function rumoDe(direcao: THREE.Vector3): number {
  return Math.atan2(-direcao.z, direcao.x)
}

/** Quando começou o aperto do botão de sair, ou null solto; e se já saiu nesse aperto. */
let inicioDoSair: number | null = null

/** Os botões apertados no quadro anterior, por mão, para cada aperto agir uma vez só. */
const apertadosNoRV = new Map<string, boolean[]>()

/** Os botões dos controles dos óculos chamam as ações das teclas (`rv.botoes` no JSON), uma vez por aperto. */
function lerOsBotoesDoRV(): void {
  const sessao = renderizador?.xr.getSession()
  if (sessao === null || sessao === undefined) return
  for (const fonte of sessao.inputSources) {
    /* As mãos sem controle chegam com o gamepad nulo no navegador do Quest, apesar do tipo dizer undefined. */
    const gamepad = fonte.gamepad ?? null
    if (gamepad === null) continue
    const mao = fonte.handedness === 'left' ? 'esquerda' : 'direita'
    const antes = apertadosNoRV.get(mao) ?? []
    for (const acao of ACOES_NO_RV) {
      const { mao: daAcao, botao } = RV.botoes[acao]
      if (daAcao === mao && (gamepad.buttons[botao]?.pressed ?? false) && !antes[botao]) NO_APERTO[acao]()
    }
    if (mao === RV.sair.mao) {
      const segurando = gamepad.buttons[RV.sair.botao]?.pressed ?? false
      if (!segurando) inicioDoSair = null
      else if (inicioDoSair === null) inicioDoSair = performance.now()
      else if (performance.now() - inicioDoSair >= RV.sair.segundos * 1000) {
        inicioDoSair = null
        sairDoRV()
      }
    }
    apertadosNoRV.set(mao, gamepad.buttons.map((b) => b.pressed))
  }
}

/** As alavancas dos controles, já sem a zona morta: a do controle esquerdo anda (para a frente e para o lado, de -1 a
    1) e a do direito gira (positivo para a esquerda). Um controle sem lado anda. */
function alavancasDoRV(): { frente: number; lado: number; giro: number } {
  const pedido = { frente: 0, lado: 0, giro: 0 }
  const sessao = renderizador?.xr.getSession()
  if (sessao === null || sessao === undefined) return pedido
  const semZona = (valor: number | undefined): number => {
    const v = valor ?? 0
    return Math.abs(v) <= RV.zona_morta ? 0 : Math.sign(v) * (Math.abs(v) - RV.zona_morta) / (1 - RV.zona_morta)
  }
  for (const fonte of sessao.inputSources) {
    const eixos = fonte.gamepad?.axes
    if (eixos === undefined || eixos.length < 4) continue
    const [x, y] = [semZona(eixos[2]), semZona(eixos[3])]
    if (fonte.handedness === 'right') pedido.giro -= x
    else {
      pedido.frente -= y
      pedido.lado += x
    }
  }
  /* O controle de videogame também anda no RV; o olhar fica com a cabeça. */
  pedido.frente += pedidoDoControle.frente
  pedido.lado += pedidoDoControle.lado
  const tamanho = Math.max(1, Math.hypot(pedido.frente, pedido.lado))
  return { frente: pedido.frente / tamanho, lado: pedido.lado / tamanho, giro: THREE.MathUtils.clamp(pedido.giro, -1, 1) }
}

/** Põe o corpo para a cabeça ficar no centro da sala, olhando para onde o olho olhava, e com o olho na altura da sala
    (ou com o chão da sala no chão de verdade, se o JSON pede e os óculos sabem onde ele fica). */
function acertarOCorpo(): void {
  if (camera === null) return
  const giro = olho.rumo - rumoDe(camera.getWorldDirection(paraOndeOlha).applyQuaternion(corpoNoRV.quaternion.clone().invert()))
  corpoNoRV.rotation.set(0, giro, 0)
  noCorpo.copy(camera.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), giro)
  const pelaAltura = RV.olho_na_altura_da_sala || !comChaoDeVerdade
  corpoNoRV.position.set(-noCorpo.x, pelaAltura ? props.sala.olho - camera.position.y : 0, -noCorpo.z)
  Object.assign(olho, { x: 0, y: 0 })
}

/** Um quadro no RV: lê a cabeça, anda e gira pelas alavancas e devolve a cabeça para dentro da margem das paredes. */
function andarNoRV(segundos: number): void {
  if (renderizador === null || camera === null) return
  corpoNoRV.updateMatrixWorld(true)
  renderizador.xr.updateCamera(camera)
  if (acertarNoRV) {
    acertarOCorpo()
    acertarNoRV = false
    corpoNoRV.updateMatrixWorld(true)
    renderizador.xr.updateCamera(camera)
  }
  naCabeca.setFromMatrixPosition(camera.matrixWorld)
  camera.getWorldDirection(paraOndeOlha)
  const [x, y] = [naCabeca.x, -naCabeca.z]
  const pedido = alavancasDoRV()
  if (pedido.giro !== 0) {
    /* Gira o corpo em volta da cabeça, que fica onde está. */
    const angulo = pedido.giro * THREE.MathUtils.degToRad(COMO_ANDAR.giro) * segundos
    noCorpo.copy(corpoNoRV.position).sub(naCabeca).applyAxisAngle(new THREE.Vector3(0, 1, 0), angulo)
    corpoNoRV.position.set(naCabeca.x + noCorpo.x, corpoNoRV.position.y, naCabeca.z + noCorpo.z)
    corpoNoRV.rotation.y += angulo
  }
  Object.assign(olho, { x, y, rumo: rumoDe(paraOndeOlha), inclinacao: Math.asin(THREE.MathUtils.clamp(paraOndeOlha.y, -1, 1)) })
  andar(pedido.frente, pedido.lado, segundos, apertada('ShiftLeft'))
  corpoNoRV.position.x += olho.x - x
  corpoNoRV.position.z -= olho.y - y
  uniformes.corpo.value.set(olho.x, olho.y, 0, naCabeca.y + LUZ_DA_SALA.sombra.acima_do_olho)
  parede.value = paredeOlhada(props.sala, olho.x, olho.y, olho.rumo)
}

/** Se a cena sai direto, sem a imagem de meio-float dos passos (modo leve ou nenhum passo ligado no RV). */
let diretoNosOculos = false

/** Liga ou desliga os passos conforme o modo leve ou o `rv` do JSON, e as peças que tomam o lugar deles no RV. */
function aplicarOsPassos(): void {
  if (renderizador === null || camera === null || passoDosFeixes === null || passoDoOfuscamento === null || brilho === null || passoDaLente === null) return
  const leve = modoLeve.value
  passoDosFeixes.enabled = !leve && (!noRV.value || RV.feixe.modo === 'passo')
  passoDoOfuscamento.enabled = !leve && (!noRV.value || RV.ofuscamento)
  brilho.enabled = !leve && (!noRV.value || RV.brilho.modo === 'passo')
  if (leve) passoDaLente.enabled = false
  if (!leve && noRV.value && RV.feixe.modo === 'peca') camera.layers.enable(CAMADA_DOS_FEIXES_NO_RV)
  else camera.layers.disable(CAMADA_DOS_FEIXES_NO_RV)
  if (!leve && noRV.value && RV.brilho.modo === 'halo') camera.layers.enable(CAMADA_DOS_HALOS)
  else camera.layers.disable(CAMADA_DOS_HALOS)
  const passos = [passoDosFeixes, passoDoOfuscamento, brilho, passoDaLente]
  diretoNosOculos = leve || (noRV.value && passos.every((passo) => !passo.enabled))
  /* O three só deixa de desenhar na imagem intermediária sem passos e sem ajuste de tons; o ajuste (a exposição dos
     olhos) volta só enquanto a cena é desenhada (`cena.onBeforeRender`), e cada material o aplica sozinho. */
  renderizador.setEffects(diretoNosOculos ? [] : passos)
  renderizador.toneMapping = diretoNosOculos ? THREE.NoToneMapping : THREE.LinearToneMapping
}

/** Pede aos óculos os quadros por segundo de `rv.quadros_por_segundo`, se eles os oferecem. */
function pedirOsQuadrosPorSegundo(sessao: XRSession): void {
  const oferecidos = sessao.supportedFrameRates
  if (oferecidos === undefined || !Array.from(oferecidos).includes(RV.quadros_por_segundo)) {
    console.info(`Os óculos não oferecem ${RV.quadros_por_segundo} quadros por segundo (oferecem: ${oferecidos === undefined ? 'nenhuma escolha' : Array.from(oferecidos).join(', ')}); ficam no deles.`)
    return
  }
  sessao.updateTargetFrameRate(RV.quadros_por_segundo).then(
    () => { console.info(`Os óculos desenham a ${sessao.frameRate ?? RV.quadros_por_segundo} quadros por segundo.`) },
    (falha: unknown) => { console.warn(`Os óculos recusaram ${RV.quadros_por_segundo} quadros por segundo.`, falha) },
  )
}

async function entrarNoRV(): Promise<void> {
  falhaDoRV.value = null
  const xr = navigator.xr
  if (xr === undefined || renderizador === null || cena === null || camera === null) return
  try {
    const sessao = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'layers', 'hand-tracking'] })
    comChaoDeVerdade = await sessao.requestReferenceSpace('local-floor').then(() => true, () => false)
    renderizador.xr.setReferenceSpaceType(comChaoDeVerdade ? 'local-floor' : 'local')
    renderizador.xr.setFramebufferScaleFactor(RV.escala_da_imagem)
    pararDeAndar()
    noRV.value = true
    aplicarOsPassos()
    corpoNoRV.position.set(0, 0, 0)
    corpoNoRV.rotation.set(0, 0, 0)
    corpoNoRV.add(camera)
    cena.add(corpoNoRV)
    acertarNoRV = true
    pegarOsControles()
    sessao.addEventListener('end', aoSairDoRV)
    await renderizador.xr.setSession(sessao)
    renderizador.xr.setFoveation(RV.foveacao)
    pedirOsQuadrosPorSegundo(sessao)
  } catch (falha) {
    aoSairDoRV()
    falhaDoRV.value = falha instanceof Error ? falha.message : String(falha)
  }
}

/** Ao sair do RV, a câmera volta para a vista da página, no lugar em que a cabeça estava. */
function aoSairDoRV(): void {
  if (!noRV.value) return
  noRV.value = false
  aplicarOsPassos()
  if (camera !== null) corpoNoRV.remove(camera)
  cena?.remove(corpoNoRV)
  olho.inclinacao = THREE.MathUtils.clamp(olho.inclinacao, -LIMITE_DA_INCLINACAO, LIMITE_DA_INCLINACAO)
  manterDentro()
  mudarOCampo(0)
  ajustarTamanho()
  pedirDesenho()
}

function sairDoRV(): void {
  void renderizador?.xr.getSession()?.end()
}

/* ---- tela cheia ---- */

const telaCheia = ref<boolean>(false)
/** Se a tela cheia pediu ao navegador a página inteira em tela cheia, para devolver ao sair. */
let pediuAoNavegador = false

async function entrarNaTelaCheia(): Promise<void> {
  telaCheia.value = true
  document.documentElement.classList.add('com-vista-em-tela-cheia')
  if (!document.fullscreenEnabled || document.fullscreenElement !== null) return
  try {
    await document.documentElement.requestFullscreen()
    pediuAoNavegador = true
  } catch (falha) {
    console.warn('O navegador não pôs a página em tela cheia; a sala só cobre a janela.', falha)
  }
}

function sairDaTelaCheia(): void {
  if (nosOculos.value) return sairDosOculos()
  telaCheia.value = false
  document.documentElement.classList.remove('com-vista-em-tela-cheia')
  if (pediuAoNavegador && document.fullscreenElement !== null) void document.exitFullscreen()
  pediuAoNavegador = false
}

function alternarTelaCheia(): void {
  if (telaCheia.value) sairDaTelaCheia()
  else void entrarNaTelaCheia()
}

/* Sair da tela cheia do navegador (Esc, gesto do sistema) sai também da tela cheia da sala. */
function aoMudarATelaCheia(): void {
  if (pediuAoNavegador && document.fullscreenElement === null) {
    pediuAoNavegador = false
    sairDaTelaCheia()
  }
}

function aoTeclarNaTelaCheia(evento: KeyboardEvent): void {
  if (evento.key === 'Escape' && telaCheia.value && !andando.value) sairDaTelaCheia()
}

/* Com o vídeo, Espaço toca ou pausa e M liga ou desliga o som, também com a mira. Não agem com Ctrl, Cmd ou Alt, num
   campo de texto nem com um botão ou link em foco, que o Espaço já aperta; a barra do tempo em foco não atrapalha. */
function aoTeclarNoVideo(evento: KeyboardEvent): void {
  if (!props.video || evento.repeat || evento.ctrlKey || evento.metaKey || evento.altKey) return
  const alvo = evento.target
  if (alvo instanceof HTMLElement && (alvo.isContentEditable || ['TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(alvo.tagName))) return
  if (alvo instanceof HTMLInputElement && alvo.type !== 'range') return
  if (evento.code === 'Space') {
    evento.preventDefault()
    tocarOuPausar()
  } else if (evento.key.toLowerCase() === 'm') {
    semSom.value = !semSom.value
  }
}

/** A legenda das teclas: as teclas e o que fazem. */
const LEGENDA_DAS_TECLAS: readonly [readonly string[], string][] = [
  [['WASD'], 'andar'], [['Q', 'E'], 'girar'], [['Shift'], 'correr'], [['C'], 'agachar'], [['Enter'], 'pular'],
]
const nomeDoBotao = (acao: AcaoDoControle): string => CONTROLE.nomes_dos_botoes[CONTROLE.botoes[acao]] ?? ''
/** A mesma legenda com um controle ligado: os nomes dos botões vêm do JSON. */
const LEGENDA_DO_CONTROLE: readonly [readonly string[], string][] = [
  [[CONTROLE.nomes_das_alavancas.esquerda], 'andar'], [[CONTROLE.nomes_das_alavancas.direita], 'olhar'],
  [[CONTROLE.nomes_dos_botoes[CONTROLE.zoom.afastar] ?? '', CONTROLE.nomes_dos_botoes[CONTROLE.zoom.aproximar] ?? ''], 'zoom'],
  [[nomeDoBotao('correr')], 'correr'], [[nomeDoBotao('agachar')], 'agachar'], [[nomeDoBotao('pular')], 'pular'],
  [[nomeDoBotao('centro')], 'centro'], [[nomeDoBotao('tela_cheia')], 'tela cheia'],
]
const legenda = computed<readonly [readonly string[], string][]>(() => {
  if (!comControle.value) return LEGENDA_DAS_TECLAS
  return props.video ? [...LEGENDA_DO_CONTROLE, [[nomeDoBotao('tocar_ou_pausar')], 'tocar ou pausar']] : LEGENDA_DO_CONTROLE
})
/** A tecla, ou o botão do controle, do Luiz e das luzes do teto. */
const teclaDoLuiz = computed<string>(() => (comControle.value ? nomeDoBotao('luiz') : 'B'))
const teclaDasLuzes = computed<string>(() => (comControle.value ? nomeDoBotao('luzes_do_teto') : 'U'))
const comRodape = inject(CHAVE_DO_RODAPE, null)
/** Se a legenda das teclas vai para o rodapé do site: só quando a página pede, há rodapé e a vista não está em tela cheia. */
/** Se a página tem o rodapé com botões (sem ele, na impressão, os botões ficam só nas teclas). */
const botoesNoRodape = computed<boolean>(() => comRodape !== null && comRodape.value && !telaCheia.value && !dicaNoRodape.value)
const dicaNoRodape = computed<boolean>(() => props.teclasNoRodape === true && comRodape !== null && comRodape.value && !telaCheia.value)
const dica = 'Arraste no lado esquerdo para andar e no resto para olhar em volta; com dois dedos, aproxime ou afaste'

/** No celular, os botões menos usados da vista ficam atrás do ⋯; um toque na vista os recolhe. */
const maisAberto = ref<boolean>(false)
/** No toque, a dica dos gestos fica sobre a vista só até o primeiro toque nela. */
const dicaDoToque = ref<boolean>(true)
function aoTocarNaVista(): void {
  maisAberto.value = false
  if (!comMouse) dicaDoToque.value = false
}

/** O que conta como alguém mexendo, para o cochilo do Luiz. */
const MEXER = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const

const observador = new ResizeObserver(ajustarTamanho)

onMounted(() => {
  if (caixa.value === null) throw new Error('A vista Sala montou sem a caixa do desenho.')
  /* A cena sai numa imagem de meio-float, que os passos tratam; o renderizador aplica no fim a exposição e as cores da
     tela, também nos óculos. */
  renderizador = new THREE.WebGLRenderer({ antialias: true, outputBufferType: THREE.HalfFloatType })
  renderizador.setPixelRatio(modoLeve.value ? 1 : Math.min(window.devicePixelRatio, 2))
  renderizador.toneMapping = THREE.LinearToneMapping
  renderizador.xr.enabled = true
  caixa.value.appendChild(renderizador.domElement)
  cena = new THREE.Scene()
  cena.background = new THREE.Color(0x000000)
  camera = new THREE.PerspectiveCamera(olho.campo, 1, 0.05, 200)
  passoDosFeixes = new PassoDosFeixes(cena)
  passoDoOfuscamento = new PassoDoOfuscamento()
  brilho = new UnrealBloomPass(new THREE.Vector2(1, 1), LUZ_DA_SALA.brilho.forca, LUZ_DA_SALA.brilho.raio, LUZ_DA_SALA.brilho.limiar)
  /* O brilho é calculado numa fração da resolução da vista (no RV, a de `rv.brilho`): borrado de qualquer jeito, sai
     igual e bem mais leve. */
  const tamanhoInteiro = brilho.setSize.bind(brilho)
  brilho.setSize = (largura: number, altura: number): void => {
    const resolucao = noRV.value ? RV.brilho.resolucao : LUZ_DA_SALA.brilho.resolucao
    tamanhoInteiro(Math.max(1, Math.round(largura * resolucao)), Math.max(1, Math.round(altura * resolucao)))
  }
  passoDaLente = new PassoDaLente()
  passoDaLente.enabled = false
  aplicarOsPassos()
  cena.onBeforeRender = (): void => { if (diretoNosOculos && renderizador !== null) renderizador.toneMapping = THREE.LinearToneMapping }
  cena.onAfterRender = (): void => { if (diretoNosOculos && renderizador !== null) renderizador.toneMapping = THREE.NoToneMapping }
  void navigator.xr?.isSessionSupported('immersive-vr').then((pode) => { temRV.value = pode }, (falha: unknown) => {
    console.warn('O navegador não disse se abre a realidade virtual; o botão Entrar em RV fica escondido.', falha)
  })
  montarASala()
  const tela = renderizador.domElement
  tela.addEventListener('pointerdown', aoApertar)
  tela.addEventListener('wheel', aoPincar, { passive: false })
  tela.addEventListener('pointermove', aoMover)
  tela.addEventListener('pointerup', aoSoltar)
  tela.addEventListener('pointercancel', aoSoltar)
  for (const tipo of MEXER) window.addEventListener(tipo, aoMexer, { passive: true })
  window.addEventListener('keydown', aoTeclar)
  window.addEventListener('gamepadconnected', aoLigarOControle)
  /* O navegador só avisa o controle uma vez por página: o que já ligou antes de a vista abrir se acha aqui. */
  for (const controle of navigator.getGamepads?.() ?? []) if (controle !== null) ligarOControle(controle)
  window.addEventListener('gamepaddisconnected', aoDesligarOControle)
  window.addEventListener('keyup', aoTeclar)
  window.addEventListener('blur', soltarAsTeclas)
  teclasDaSala.value = TECLAS
  document.addEventListener('pointerlockchange', aoMudarOCursor)
  document.addEventListener('fullscreenchange', aoMudarATelaCheia)
  window.addEventListener('keydown', aoTeclarNaTelaCheia)
  window.addEventListener('keydown', aoTeclarNoVideo)
  window.addEventListener('pagehide', guardarOlhoAgora)
  emPe.addEventListener('change', aoVirarOCelular)
  if (temGiroscopio && comOGiroscopio) ligarGiroscopio()
  observador.observe(caixa.value)
  ajustarTamanho()
  renderizador.setAnimationLoop(desenhar)
  void carregarAFita()
})

watch(() => props.fita, () => { if (!props.video) void carregarAFita() })
watch([filme, () => props.fluxo], ([video, fluxo]) => {
  if (video === null || fluxo === undefined) return
  video.srcObject = fluxo
  void video.play()
}, { immediate: true })
watch(() => props.inicio, irAoInicio)
watch(() => props.sala, montarASala)
watch(() => props.linhas, (ligadas) => { if (linhas !== null) linhas.visible = ligadas; pedirDesenho() })

function guardarOlhoAgora(): void {
  guardarOlho(chaveDoOlho)
}

onBeforeUnmount(() => {
  guardarOlho(chaveDoOlho)
  doLuiz.guardado = { caminhada: { ...caminhada }, gestos: { ...gestos } }
  pararDeAndar()
  desligarGiroscopio()
  if (telaCheia.value) sairDaTelaCheia()
  document.removeEventListener('fullscreenchange', aoMudarATelaCheia)
  window.removeEventListener('keydown', aoTeclarNaTelaCheia)
  window.removeEventListener('keydown', aoTeclarNoVideo)
  window.removeEventListener('pagehide', guardarOlhoAgora)
  emPe.removeEventListener('change', aoVirarOCelular)
  sairDosOculos()
  sairDoRV()
  renderizador?.setAnimationLoop(null)
  observador.disconnect()
  for (const tipo of MEXER) window.removeEventListener(tipo, aoMexer)
  window.removeEventListener('keydown', aoTeclar)
  window.removeEventListener('gamepadconnected', aoLigarOControle)
  window.removeEventListener('gamepaddisconnected', aoDesligarOControle)
  window.removeEventListener('keyup', aoTeclar)
  window.removeEventListener('blur', soltarAsTeclas)
  teclasDaSala.value = new Set<string>()
  document.removeEventListener('pointerlockchange', aoMudarOCursor)
  descartar(telas)
  descartar(linhas)
  descartar(frestas)
  descartar(teto)
  descartar(pecas)
  descartar(feixes)
  for (const materialDoFeixe of materiaisDosFeixes) materialDoFeixe.dispose()
  material.map?.dispose()
  material.dispose()
  materialDoTeto.dispose()
  for (const materialDaPeca of [materialDaBarra, materialDosProjetores, materialDasCaixas, materialAcimaDasTelas, materialDasLuminarias, ...Object.values(materiaisDoBoneco), ...Object.values(materiaisDeQuemVe)]) materialDaPeca.dispose()
  for (const passo of [passoDosFeixes, passoDoOfuscamento, brilho, passoDaLente]) passo?.dispose()
  renderizador?.setEffects(null)
  renderizador?.dispose()
})
</script>

<template>
  <div class="sala-em-3d" :class="{ 'tela-cheia': telaCheia, 'nos-oculos': nosOculos }">
    <div class="vista-da-sala">
      <div ref="caixa" class="desenho" :aria-label="`${descricao}: a sala em 3D`" @pointerdown="aoTocarNaVista" />
    <div class="por-cima">
      <span class="olhando">Parede {{ parede }}</span>
      <!-- No computador, os botões ficam todos numa fileira; no celular, o zoom, o giroscópio, os óculos e o RV ficam no
           painel do ⋯ (`.mais`), e só Centro e Tela cheia ficam à vista. -->
      <span class="botoes">
        <button v-if="comMouse" type="button" class="mira" :aria-pressed="andando" data-dica="Prende o cursor: o mouse olha em volta, e as setas também andam" @click="andando ? pararDeAndar() : comecarAAndar()">
          {{ andando ? 'Sair da mira (Esc)' : 'Mira' }}
        </button>
        <span id="mais-da-sala" class="mais" :class="{ aberto: maisAberto }">
          <span class="linha-do-zoom">
            <button type="button" aria-label="Afastar" data-dica="Afasta: mostra mais da sala" @click="mudarOCampo(COMO_ANDAR.passo_do_campo)">−</button>
            <input
              class="zoom" type="range" :min="COMO_ANDAR.campo_minimo" :max="COMO_ANDAR.campo_maximo" step="any"
              :value="COMO_ANDAR.campo_minimo + COMO_ANDAR.campo_maximo - campo" aria-label="Zoom" data-dica="Zoom: para a direita aproxima"
              @input="mudarOCampo(COMO_ANDAR.campo_minimo + COMO_ANDAR.campo_maximo - Number(($event.target as HTMLInputElement).value) - campo)"
            >
            <button type="button" aria-label="Aproximar" data-dica="Aproxima: mostra menos da sala, maior" @click="mudarOCampo(-COMO_ANDAR.passo_do_campo)">+</button>
          </span>
          <button v-if="temRV" type="button" data-dica="Abre a sala nos óculos de realidade virtual" @click="entrarNoRV">Entrar em RV</button>
          <button v-if="temGiroscopio" type="button" data-dica="Divide a tela em duas, uma por olho, para os óculos de papelão" @click="entrarNosOculos">Óculos no celular</button>
          <button v-if="temGiroscopio" type="button" :aria-pressed="comGiroscopio" @click="alternarGiroscopio">
            {{ comGiroscopio ? 'Girar arrastando' : 'Girar com o celular' }}
          </button>
          <button type="button" class="modo-leve" :aria-pressed="modoLeve" aria-keyshortcuts="L" data-dica="Desliga feixes, brilho e reduz resolução para rodar mais leve (L)" @click="alternarModoLeve">
            Modo leve
          </button>
        </span>
        <button type="button" class="centro" data-dica="Volta ao centro da sala, olhando para a parede A" @click="voltarAoCentro">Centro</button>
        <button type="button" class="abrir-mais" aria-label="Mais controles da vista" aria-controls="mais-da-sala" :aria-expanded="maisAberto" @click="maisAberto = !maisAberto">⋯</button>
        <button type="button" class="tela-cheia-botao" :aria-pressed="telaCheia" :data-dica="telaCheia ? 'Sai da tela cheia (Esc)' : 'Abre a vista em tela cheia'" @click="alternarTelaCheia">
          {{ telaCheia ? (comMouse ? 'Sair (Esc)' : 'Sair') : 'Tela cheia' }}
        </button>
      </span>
    </div>
    <div v-if="telaCheia && $slots['tela-cheia']" class="sobre-a-vista">
      <slot name="tela-cheia" />
    </div>
    <video
      v-if="video" ref="filme" class="filme" :autoplay="fluxo !== undefined" crossorigin="anonymous" playsinline :muted="semSom || fluxo !== undefined" preload="auto"
      @loadedmetadata="irAoInicio" @loadeddata="aoMudarOQuadro" @seeked="aoMudarOQuadro" @timeupdate="aoAndarOVideo" @play="tocando = true" @pause="tocando = false" @ended="aoAcabarOVideo"
    />
    <div v-if="alavancaNaTela !== null" class="alavanca" :style="{ left: `${alavancaNaTela.x}px`, top: `${alavancaNaTela.y}px`, width: `${2 * ALAVANCA.pixels_ate_a_velocidade_cheia}px` }" aria-hidden="true">
      <span class="botao-da-alavanca" :style="{ transform: `translate(${alavancaNaTela.dx}px, ${alavancaNaTela.dy}px)` }" />
    </div>
    <div v-else-if="!comMouse" class="alavanca parada" :style="{ left: `${50 * ALAVANCA.parte_da_tela}%`, width: `${2 * ALAVANCA.pixels_ate_a_velocidade_cheia}px` }" aria-hidden="true">
      <span class="botao-da-alavanca" />
    </div>
    <p v-if="nosOculos" class="aviso-dos-oculos">Deite o celular e encaixe nos óculos. Um toque na tela ou o celular em pé sai.</p>
    <p v-if="erro !== null" class="erro">{{ erro }}</p>
    <p v-if="falhaDoGiroscopio !== null" class="erro" role="alert">O giroscópio não ligou: {{ falhaDoGiroscopio }}</p>
    <p v-if="falhaDoRV !== null" class="erro" role="alert">A realidade virtual não abriu: {{ falhaDoRV }}</p>
    <!-- No toque, a dica dos gestos fica sobre a vista até o primeiro toque. -->
    <p v-if="!andando && !comMouse && !comControle && dicaDoToque" class="dica do-toque">{{ dica }}</p>
    <div v-if="video && !fluxo" class="controles-do-video">
      <button type="button" :aria-label="tocando ? 'Pausar' : 'Tocar'" data-dica="Tocar ou pausar (Espaço)" @click="tocarOuPausar">{{ tocando ? '❚❚' : '▶' }}</button>
      <button type="button" aria-label="Voltar 10 segundos" data-dica="Voltar 10 segundos" @click="saltarSegundos(-10)">-10s</button>
      <button type="button" aria-label="Avançar 10 segundos" data-dica="Avançar 10 segundos" @click="saltarSegundos(10)">+10s</button>
      <button type="button" :aria-label="semSom ? 'Ligar o som' : 'Desligar o som'" :aria-pressed="semSom" data-dica="Ligar ou desligar o som (M)" @click="semSom = !semSom">{{ semSom ? '🔇' : '🔊' }}</button>
      <input v-if="volumeMuda" v-model.number="volume" class="volume" type="range" min="0" max="1" step="any" aria-label="Volume do vídeo" data-dica="Volume do vídeo">
      <input type="range" min="0" :max="duracao || 0" step="0.1" :value="segundo" aria-label="Tempo do vídeo" @input="irAoSegundo">
      <span class="tempo">{{ emSegundos(segundo) }} / {{ emSegundos(duracao) }}</span>
      <slot name="controles-do-video" />
    </div>
    </div>
    <p v-if="!dicaNoRodape && (comMouse || comControle)" class="legenda-das-teclas">
      <span v-for="[teclas, acao] in legenda" :key="acao"><kbd v-for="tecla in teclas" :key="tecla">{{ tecla }}</kbd>{{ acao }}</span>
      <span v-if="!comControle">arrastar: olhar</span>
    </p>
    <Teleport defer :to="`#${LUGAR_DOS_BOTOES}`" :disabled="!dicaNoRodape">
      <div v-if="dicaNoRodape" class="no-rodape">
        <button type="button" class="pilula" :class="{ cheia: comBoneco }" :aria-pressed="comBoneco" aria-keyshortcuts="B" data-dica="Mostra ou esconde o Luiz andando pela sala, para dar a escala" @click="alternarOBoneco">
          <kbd>{{ teclaDoLuiz }}</kbd> Luiz
        </button>
        <button type="button" class="pilula" :class="{ cheia: comLuzesDoTeto }" :aria-pressed="comLuzesDoTeto" aria-keyshortcuts="U" data-dica="Acende ou apaga as luzes do teto da sala" @click="alternarAsLuzesDoTeto">
          <kbd>{{ teclaDasLuzes }}</kbd> Luzes do teto
        </button>
        <p v-if="comMouse || comControle" class="dica-no-rodape">
          <span v-for="[teclas, acao] in legenda" :key="acao"><kbd v-for="tecla in teclas" :key="tecla">{{ tecla }}</kbd>{{ acao }}</span>
          <span v-if="!comControle">arrastar: olhar</span>
        </p>
      </div>
    </Teleport>
    <!-- Nas outras páginas, a legenda fica abaixo da vista, mas o Luiz e as luzes do teto continuam no rodapé. -->
    <Teleport defer :to="`#${LUGAR_DOS_BOTOES}`" :disabled="!botoesNoRodape">
      <div v-if="botoesNoRodape" class="no-rodape so-botoes">
        <button type="button" class="pilula" :class="{ cheia: comBoneco }" :aria-pressed="comBoneco" aria-keyshortcuts="B" data-dica="Mostra ou esconde o Luiz andando pela sala, para dar a escala" @click="alternarOBoneco">
          <kbd>{{ teclaDoLuiz }}</kbd> Luiz
        </button>
        <button type="button" class="pilula" :class="{ cheia: comLuzesDoTeto }" :aria-pressed="comLuzesDoTeto" aria-keyshortcuts="U" data-dica="Acende ou apaga as luzes do teto da sala" @click="alternarAsLuzesDoTeto">
          <kbd>{{ teclaDasLuzes }}</kbd> Luzes do teto
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.sala-em-3d { --altura-solta: min(78vh, 56vw); display: flex; flex-direction: column; height: var(--altura-solta); }
/* O celular em pé: a vista larga ficaria baixa demais; ela ocupa boa parte da tela, e o resto da página continua abaixo. */
@media (orientation: portrait) and (max-width: 700px) { .sala-em-3d { --altura-solta: 62dvh; } }
/* O celular deitado: a vista cabe na tela entre a barra do site e o rodapé, rolando a página até ela. */
@media (orientation: landscape) and (max-height: 500px) { .sala-em-3d { --altura-solta: calc(100dvh - var(--rodape) - 8px); } }
.sala-em-3d.tela-cheia { position: fixed; inset: 0; z-index: 100; height: 100dvh !important; background: #000; }   /* as páginas dão à sala a altura da área delas */
.vista-da-sala { position: relative; flex: 1 1 auto; min-height: 0; background: #000; }
/* O que a página põe por cima da vista em tela cheia fica abaixo da barra da sala: só o que ela desenha recebe o toque,
   o resto gira a vista. */
.sobre-a-vista { position: absolute; inset: 44px 0 0; z-index: 5; pointer-events: none; }
.sobre-a-vista > :deep(*) { pointer-events: auto; }
.desenho { width: 100%; height: 100%; touch-action: none; cursor: grab; }
.desenho:active { cursor: grabbing; }
.por-cima {
  position: absolute; left: 0; right: 0; top: 0; display: flex; justify-content: space-between; align-items: center;
  padding: 8px 10px; pointer-events: none;
}
.olhando { white-space: nowrap; font-weight: 600; color: rgba(255, 255, 255, .8); text-shadow: 0 1px 3px #000; }
.botoes { position: relative; display: flex; align-items: center; gap: 6px; pointer-events: auto; }
/* No computador, o painel do ⋯ se desfaz e os botões dele entram na fileira, na ordem: Mira, zoom, Centro, RV, óculos,
   giroscópio, Tela cheia. */
.mais, .linha-do-zoom { display: contents; }
.abrir-mais { display: none; }
.linha-do-zoom > * { order: 1; }
.botoes .centro { order: 2; }
.mais > button { order: 3; }
.botoes .tela-cheia-botao { order: 4; }
.botoes button { padding: 3px 10px; font-size: 13px; background: rgba(0, 0, 0, .55); }
.botoes button[aria-pressed="true"] { border-color: var(--ambar); }
.botoes .zoom { width: 110px; accent-color: var(--ambar); }
/* A dica dos gestos, no toque: um balão no alto, abaixo da barra, até o primeiro toque na vista. */
.dica.do-toque {
  position: absolute; top: 64px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px);
  margin: 0; padding: 8px 12px; font-size: 13px; text-align: center; color: var(--texto);
  background: rgba(0, 0, 0, .65); border-radius: 10px; pointer-events: none;
}
.legenda-das-teclas {
  display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 12px;
  margin: 0; padding: 6px 8px 0; font-size: 12px; color: var(--apagado);
}
.legenda-das-teclas span { white-space: nowrap; }
.no-rodape { display: flex; align-items: center; gap: 16px; order: 1; }
.no-rodape.so-botoes { gap: 6px; }
.legenda-das-teclas kbd, .no-rodape kbd {
  display: inline-block; min-width: 17px; padding: 0 4px; text-align: center;
  font: 600 11px/16px ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  color: var(--ambar); border: 1px solid var(--borda); border-radius: 4px; background: var(--fundo);
}
.no-rodape .pilula { white-space: nowrap; }
.no-rodape .pilula kbd { margin-right: 5px; }
.no-rodape .pilula.cheia kbd { color: var(--fundo); background: none; border-color: rgba(0, 0, 0, .35); }
.dica-no-rodape { display: flex; gap: 14px; margin: 0; font-size: 12px; color: var(--apagado); white-space: nowrap; }
.legenda-das-teclas kbd + kbd, .dica-no-rodape kbd + kbd { margin-left: 2px; }
.legenda-das-teclas kbd:last-of-type, .dica-no-rodape kbd:last-of-type { margin-right: 4px; }
.filme { display: none; }
.controles-do-video {
  position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 10px; padding: 6px 10px;
  background: linear-gradient(transparent, rgba(0, 0, 0, .7));
}
.controles-do-video button { min-width: 34px; padding: 2px 8px; font-size: 13px; background: rgba(0, 0, 0, .55); }
.controles-do-video input { flex: 1; accent-color: var(--ambar); }
.controles-do-video input.volume { flex: 0 0 90px; }
.controles-do-video .tempo { font-size: 12px; color: rgba(255, 255, 255, .8); font-variant-numeric: tabular-nums; }
.erro { position: absolute; inset: 40% 0 auto; text-align: center; color: var(--texto); }
/* Nos óculos, só a vista: os botões, a legenda, a alavanca e os controles do vídeo somem (o vídeo segue tocando). O
   aviso aparece só com o celular em pé. */
.nos-oculos .por-cima, .nos-oculos .dica, .nos-oculos .alavanca, .nos-oculos .controles-do-video, .nos-oculos .sobre-a-vista, .nos-oculos .legenda-das-teclas { display: none; }
.aviso-dos-oculos {
  position: absolute; inset: auto 16px 40%; margin: 0; padding: 10px 14px; text-align: center; font-size: 15px;
  color: var(--texto); background: rgba(0, 0, 0, .7); border-radius: 8px; pointer-events: none;
}
@media (orientation: landscape) { .aviso-dos-oculos { display: none; } }
/* A alavanca de toque: o círculo onde o dedo encostou e o botão que o segue. Parada, um círculo apagado mostra onde ela fica. */
.alavanca {
  position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); border: 2px solid rgba(255, 255, 255, .35);
  border-radius: 50%; display: grid; place-items: center; pointer-events: none;
}
.alavanca.parada { top: auto; bottom: 40%; transform: translate(-50%, 50%); opacity: .45; }
.botao-da-alavanca { width: 40%; aspect-ratio: 1; border-radius: 50%; background: rgba(255, 255, 255, .35); }
/* Na tela pequena, os botões quebram em mais de uma linha, à direita, e os controles do vídeo também. */
.por-cima { gap: 8px; }
.botoes { flex-wrap: wrap; justify-content: flex-end; }
@media (max-width: 640px) {
  .por-cima { align-items: flex-start; }
  .botoes .zoom { width: 72px; }
  .controles-do-video { flex-wrap: wrap; row-gap: 4px; }
  .controles-do-video input:not(.volume) { flex-basis: 100%; order: 1; }
  .controles-do-video input.volume { flex: 1 1 60px; }
}
/* No rodapé, o Luiz e as luzes do teto seguem o tamanho dos botões de tela (`BotoesDeTela.vue`). */
@media (max-width: 900px) {
  .no-rodape kbd { display: none; }
  .no-rodape .pilula { padding: 4px 9px; font-size: 12px; }
}
@media (max-width: 700px) {
  .no-rodape .pilula { padding: 4px 10px; font-size: 13px; }
}
/* No dedo: os botões e as barras com altura para o toque (44 px), uma fileira só no alto, com o resto no painel do ⋯. */
@media (pointer: coarse) {
  .botoes { flex-wrap: nowrap; }
  .botoes button, .controles-do-video button { min-height: 44px; min-width: 44px; padding: 0 12px; font-size: 15px; }
  .botoes .zoom, .controles-do-video input { min-height: 32px; }
  .abrir-mais { display: inline-block; order: 3; font-size: 20px; line-height: 1; }
  .mais { display: none; }
  .mais.aberto {
    position: absolute; top: calc(100% + 6px); right: 0; z-index: 6; display: flex; flex-direction: column; align-items: stretch; gap: 6px;
    width: max-content; min-width: 220px; max-width: calc(100vw - 24px); padding: 8px;
    background: rgba(0, 0, 0, .85); border: 1px solid var(--borda); border-radius: 12px;
  }
  .mais.aberto .linha-do-zoom { display: flex; align-items: center; gap: 6px; }
  .mais.aberto .zoom { flex: 1; width: auto; min-width: 100px; }
  .sobre-a-vista { top: 60px; }
  .no-rodape kbd { display: none; }
  .no-rodape .pilula { min-height: 40px; }
}
/* Em tela cheia no iPhone, os controles ficam fora do recorte e da barra de início. */
.tela-cheia .por-cima { padding: max(8px, env(safe-area-inset-top)) max(10px, var(--seguro-direita)) 8px max(10px, var(--seguro-esquerda)); }
.tela-cheia .controles-do-video { padding: 6px max(10px, var(--seguro-direita)) max(6px, var(--seguro-embaixo)) max(10px, var(--seguro-esquerda)); }
.tela-cheia .legenda-das-teclas { padding: 6px max(10px, var(--seguro-direita)) max(6px, var(--seguro-embaixo)) max(10px, var(--seguro-esquerda)); }
.tela-cheia .sobre-a-vista { left: var(--seguro-esquerda); right: var(--seguro-direita); }
</style>
