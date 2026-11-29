import Hls, { type Level } from 'hls.js'
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/* Liga um <video> ao endereço dele: o MP4 vai direto no `src`; a playlist HLS (`.m3u8`) toca pelo hls.js, que escolhe a
   qualidade pela rede, ou pelo HLS do próprio navegador onde não há MediaSource (o Safari do iPhone). As qualidades são
   os degraus da playlist mestre, do maior para o menor; `escolher(-1)` volta à escolha automática. */

export interface QualidadeDoVideo {
  indice: number
  largura: number
  altura: number
}

export interface FonteDoVideo {
  /** Os degraus do HLS que o hls.js abriu; vazio no MP4 e no HLS do navegador. */
  qualidades: Ref<readonly QualidadeDoVideo[]>
  /** O degrau escolhido, ou -1 na escolha automática. */
  escolhida: Ref<number>
  /** O degrau que está tocando agora (na automática, o que a rede deu). */
  tocando: Ref<number>
  escolher: (indice: number) => void
}

export function ehHls(endereco: string): boolean {
  return new URL(endereco, 'http://x').pathname.endsWith('.m3u8')
}

function emOrdem(niveis: readonly Level[]): QualidadeDoVideo[] {
  return niveis.map((nivel, indice) => ({ indice, largura: nivel.width, altura: nivel.height })).sort((a, b) => b.largura - a.largura)
}

export function useFonteDoVideo(video: Ref<HTMLVideoElement | null>, endereco: Ref<string | undefined>): FonteDoVideo {
  const qualidades = ref<readonly QualidadeDoVideo[]>([])
  const escolhida = ref<number>(-1)
  const tocando = ref<number>(-1)
  let hls: Hls | null = null

  function soltar(): void {
    hls?.destroy()
    hls = null
    qualidades.value = []
    escolhida.value = -1
    tocando.value = -1
  }

  function ligar(elemento: HTMLVideoElement, url: string): void {
    soltar()
    if (!ehHls(url) || !Hls.isSupported()) {
      elemento.src = url
      return
    }
    const meu = new Hls({ capLevelToPlayerSize: false })
    hls = meu
    meu.on(Hls.Events.MANIFEST_PARSED, () => { qualidades.value = emOrdem(meu.levels) })
    meu.on(Hls.Events.LEVEL_SWITCHED, (_evento, dados) => { tocando.value = dados.level })
    meu.on(Hls.Events.ERROR, (_evento, dados) => {
      if (!dados.fatal) return
      if (dados.type === Hls.ErrorTypes.NETWORK_ERROR) meu.startLoad()
      else if (dados.type === Hls.ErrorTypes.MEDIA_ERROR) meu.recoverMediaError()
      else throw new Error(`O vídeo ${url} não abriu: ${dados.details}`)
    })
    meu.loadSource(url)
    meu.attachMedia(elemento)
  }

  function escolher(indice: number): void {
    if (hls === null) return
    hls.currentLevel = indice
    escolhida.value = indice
  }

  watch([video, endereco], ([elemento, url]) => {
    if (elemento === null || url === undefined) {
      soltar()
      return
    }
    ligar(elemento, url)
  }, { immediate: true })

  onBeforeUnmount(soltar)
  return { qualidades, escolhida, tocando, escolher }
}
