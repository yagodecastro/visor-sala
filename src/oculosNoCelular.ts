/* As câmeras dos óculos de papelão: a tela deitada dividida em duas metades, a da esquerda para o olho esquerdo e a da
   direita para o direito. Cada olho fica a meia distância entre os olhos da cabeça, para o lado, olhando para onde ela
   olha, com a abertura dada e a proporção da metade da tela. O `viewport` de cada um é a metade dele, em pixels da
   imagem desenhada, contados de baixo à esquerda, como o three.js os lê numa `ArrayCamera`. */
import * as THREE from 'three'

/** Os dois olhos, esquerdo e direito, prontos para a `ArrayCamera`. */
export type OlhosDosOculos = [THREE.PerspectiveCamera, THREE.PerspectiveCamera]

/** Câmeras de olho que o three.js não reposiciona sozinho: quem as acerta é `acertarOsOlhos`. */
export function montarOsOlhos(): OlhosDosOculos {
  const olho = (): THREE.PerspectiveCamera => {
    const camera = new THREE.PerspectiveCamera()
    camera.matrixAutoUpdate = false
    camera.matrixWorldAutoUpdate = false
    camera.viewport = new THREE.Vector4()
    return camera
  }
  return [olho(), olho()]
}

/** Põe os dois olhos na cabeça: `largura` e `altura` são as da imagem inteira, em pixels; `distancia`, entre os olhos,
    em metros; `campo`, a abertura vertical de cada olho, em graus. A cabeça precisa da `matrixWorld` em dia. */
export function acertarOsOlhos(cabeca: THREE.PerspectiveCamera, olhos: OlhosDosOculos, largura: number, altura: number, distancia: number, campo: number): void {
  const metade = Math.floor(largura / 2)
  olhos.forEach((olho, i) => {
    const lado = i === 0 ? -1 : 1
    const larguraDoOlho = i === 0 ? metade : largura - metade
    olho.fov = campo
    olho.aspect = larguraDoOlho / altura
    olho.near = cabeca.near
    olho.far = cabeca.far
    olho.updateProjectionMatrix()
    olho.matrixWorld.copy(cabeca.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(lado * distancia / 2, 0, 0))
    olho.matrixWorldInverse.copy(olho.matrixWorld).invert()
    olho.viewport?.set(i === 0 ? 0 : metade, 0, larguraDoOlho, altura)
  })
}
