/* O rodapé do site (`App.vue`) recebe os botões de tela da página aberta (`BotoesDeTela.vue`) e só aparece
   quando a página os tem. A versão para imprimir não tem rodapé, e um componente montado sozinho também não:
   aí os botões ficam onde a página os põe. */
import type { ComputedRef, InjectionKey } from 'vue'

/** Verdadeiro quando o site tem rodapé para os botões. Quem o oferece é `App.vue`. */
export const CHAVE_DO_RODAPE: InjectionKey<ComputedRef<boolean>> = Symbol('rodapé do site')

/** O `id` do rodapé, em que os botões da página entram. */
export const LUGAR_DOS_BOTOES = 'botoes-de-tela'
