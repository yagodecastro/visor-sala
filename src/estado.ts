import { ref, type Ref } from 'vue'

/** Quantas galerias estão abertas em tela cheia. Enquanto houver uma, as teclas da página não agem. */
export const galeriasAbertas: Ref<number> = ref(0)

/** Se a mira da vista Sala está ligada. Enquanto está, as setas andam e não servem de atalho da página. */
export const salaAndando: Ref<boolean> = ref(false)

/** As teclas (`KeyboardEvent.code`) que a vista Sala aberta usa para andar e girar: enquanto ela está na página, elas não
    servem de atalho da página. */
export const teclasDaSala: Ref<ReadonlySet<string>> = ref(new Set<string>())
