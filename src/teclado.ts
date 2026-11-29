import { galeriasAbertas, salaAndando, teclasDaSala } from './estado'

function emCampoDeTexto(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false
  if (alvo.isContentEditable) return true
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)
}

const SETAS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

/** Diz se uma tecla pode virar atalho da página: sem Ctrl, Cmd ou Alt, fora de campo de texto, sem a galeria em tela
    cheia aberta e fora das teclas que a vista Sala aberta usa para andar (com a mira ligada, também as setas). */
export function teclaLivre(evento: KeyboardEvent): boolean {
  if (evento.ctrlKey || evento.metaKey || evento.altKey) return false
  if (teclasDaSala.value.has(evento.code)) return false
  if (salaAndando.value && SETAS.has(evento.code)) return false
  if (galeriasAbertas.value > 0) return false
  return !emCampoDeTexto(evento.target)
}
