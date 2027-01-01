import { computed, onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'

/* Playback state and commands for one video, or for several videos that play together (the files behind a live strip).
   The longest one sets the clock and the first one gives the sound. Space plays or pauses and M toggles the sound. */

export interface VideoControls {
  playing: Ref<boolean>
  muted: Ref<boolean>
  /** From 0 to 1. */
  volume: Ref<number>
  /** False where the browser ignores the page's volume (iPhone: only the device buttons change it). */
  canSetVolume: boolean
  time: Ref<number>
  duration: Ref<number>
  toggle: () => void
  seek: (seconds: number) => void
  skip: (delta: number) => void
}

function browserSetsVolume(): boolean {
  const probe = document.createElement('video')
  probe.volume = 0.5
  return probe.volume === 0.5
}

/** Whether the key belongs to the element in focus: a text field, or a button or link that Space already presses. */
function keyIsTaken(event: KeyboardEvent): boolean {
  const target = event.target
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement) return target.type !== 'range'
  return target.isContentEditable || ['TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)
}

export function useVideoControls(source: MaybeRefOrGetter<readonly HTMLVideoElement[]>): VideoControls {
  const videos = computed<readonly HTMLVideoElement[]>(() => toValue(source))
  const playing = ref<boolean>(false)
  const muted = ref<boolean>(false)
  const volume = ref<number>(1)
  const time = ref<number>(0)
  const duration = ref<number>(0)

  const longest = computed<HTMLVideoElement | null>(() =>
    videos.value.reduce<HTMLVideoElement | null>((best, video) => (best === null || video.duration > best.duration ? video : best), null))

  function read(): void {
    const video = longest.value
    playing.value = video !== null && !video.paused
    time.value = video?.currentTime ?? 0
    duration.value = video !== null && Number.isFinite(video.duration) ? video.duration : 0
  }

  const EVENTS = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked', 'play', 'pause', 'emptied'] as const
  watch(longest, (video, _before, onCleanup) => {
    read()
    if (video === null) return
    for (const name of EVENTS) video.addEventListener(name, read)
    onCleanup(() => { for (const name of EVENTS) video.removeEventListener(name, read) })
  }, { immediate: true })

  watch([videos, muted, volume], () => {
    videos.value.forEach((video, index) => {
      video.muted = muted.value || index > 0
      video.volume = volume.value
    })
  }, { immediate: true })

  function toggle(): void {
    if (longest.value === null) return
    if (longest.value.paused) for (const video of videos.value) void video.play()
    else for (const video of videos.value) video.pause()
  }

  /** A shorter video repeats while the longest one plays, so it goes to the matching point of its own loop. */
  function seek(seconds: number): void {
    const target = Math.min(Math.max(seconds, 0), duration.value)
    for (const video of videos.value) video.currentTime = video === longest.value ? target : target % video.duration
    time.value = target
  }

  function skip(delta: number): void {
    if (longest.value !== null) seek(longest.value.currentTime + delta)
  }

  function onKey(event: KeyboardEvent): void {
    if (videos.value.length === 0 || event.repeat || event.ctrlKey || event.metaKey || event.altKey || keyIsTaken(event)) return
    if (event.code === 'Space') {
      event.preventDefault()
      toggle()
    } else if (event.key.toLowerCase() === 'm') {
      muted.value = !muted.value
    }
  }

  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

  return { playing, muted, volume, canSetVolume: browserSetsVolume(), time, duration, toggle, seek, skip }
}
