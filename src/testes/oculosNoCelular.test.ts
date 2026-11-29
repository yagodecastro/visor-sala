import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { acertarOsOlhos, montarOsOlhos } from '../oculosNoCelular'

describe('os olhos dos óculos no celular', () => {
  const cabeca = new THREE.PerspectiveCamera(60, 2, 0.05, 200)
  cabeca.position.set(1, 1.6, -2)
  cabeca.rotation.set(0, Math.PI / 2, 0)
  cabeca.updateMatrixWorld()
  const olhos = montarOsOlhos()
  acertarOsOlhos(cabeca, olhos, 1001, 500, 0.064, 90)
  const [esquerdo, direito] = olhos

  it('cada olho fica a meia distância para o seu lado da cabeça, e o esquerdo fica à esquerda de quem olha', () => {
    const naCabeca = (olho: THREE.PerspectiveCamera): THREE.Vector3 =>
      new THREE.Vector3().setFromMatrixPosition(olho.matrixWorld).applyMatrix4(cabeca.matrixWorldInverse)
    expect(naCabeca(esquerdo).x).toBeCloseTo(-0.032)
    expect(naCabeca(direito).x).toBeCloseTo(0.032)
    expect(naCabeca(esquerdo).distanceTo(naCabeca(direito))).toBeCloseTo(0.064)
  })

  it('os dois olham para onde a cabeça olha', () => {
    const frente = (camera: THREE.Camera): THREE.Vector3 =>
      new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld)
    expect(frente(esquerdo).distanceTo(frente(cabeca))).toBeCloseTo(0)
    expect(frente(direito).distanceTo(frente(cabeca))).toBeCloseTo(0)
  })

  it('a tela se divide em duas metades lado a lado, sem sobra nem sobreposição, com a abertura dada', () => {
    expect(esquerdo.viewport?.toArray()).toEqual([0, 0, 500, 500])
    expect(direito.viewport?.toArray()).toEqual([500, 0, 501, 500])
    expect(esquerdo.aspect).toBeCloseTo(1)
    expect(esquerdo.fov).toBe(90)
    esquerdo.matrixWorldInverse.clone().multiply(esquerdo.matrixWorld).elements.forEach((valor, i) =>
      expect(valor).toBeCloseTo(new THREE.Matrix4().elements[i] ?? NaN),
    )
  })
})
