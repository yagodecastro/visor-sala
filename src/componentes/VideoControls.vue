<script setup lang="ts">
/* The video bar over the bottom of a view: play, -10s, +10s, sound, volume and time. State comes from `useVideoControls`;
   the slot takes what the page adds at the end of the bar. */
import type { VideoControls } from '../composables/useVideoControls'

const props = defineProps<{ controls: VideoControls }>()
const { playing, muted, volume, canSetVolume, time, duration, toggle, seek, skip } = props.controls

function onSeek(event: Event): void {
  if (event.target instanceof HTMLInputElement) seek(Number(event.target.value))
}

function inSeconds(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}s`
}
</script>

<template>
  <div class="controles-do-video">
    <button type="button" :aria-label="playing ? 'Pausar' : 'Tocar'" data-dica="Tocar ou pausar (Espaço)" @click="toggle">{{ playing ? '❚❚' : '▶' }}</button>
    <button type="button" aria-label="Voltar 10 segundos" data-dica="Voltar 10 segundos" @click="skip(-10)">-10s</button>
    <button type="button" aria-label="Avançar 10 segundos" data-dica="Avançar 10 segundos" @click="skip(10)">+10s</button>
    <button type="button" :aria-label="muted ? 'Ligar o som' : 'Desligar o som'" :aria-pressed="muted" data-dica="Ligar ou desligar o som (M)" @click="muted = !muted">{{ muted ? '🔇' : '🔊' }}</button>
    <input v-if="canSetVolume" v-model.number="volume" class="volume" type="range" min="0" max="1" step="any" aria-label="Volume do vídeo" data-dica="Volume do vídeo">
    <input type="range" min="0" :max="duration" step="0.1" :value="time" aria-label="Tempo do vídeo" @input="onSeek">
    <span class="tempo">{{ inSeconds(time) }} / {{ inSeconds(duration) }}</span>
    <slot />
  </div>
</template>

<style scoped>
.controles-do-video {
  position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: 10px; padding: 6px 10px;
  background: linear-gradient(transparent, rgba(0, 0, 0, .7));
}
button { min-width: 34px; padding: 2px 8px; font-size: 13px; background: rgba(0, 0, 0, .55); }
input { flex: 1; accent-color: var(--ambar); }
input.volume { flex: 0 0 90px; }
.tempo { font-size: 12px; color: rgba(255, 255, 255, .8); font-variant-numeric: tabular-nums; }
@media (max-width: 640px) {
  .controles-do-video { flex-wrap: wrap; row-gap: 4px; }
  input:not(.volume) { flex-basis: 100%; order: 1; }
  input.volume { flex: 1 1 60px; }
}
@media (pointer: coarse) {
  button { min-height: 44px; min-width: 44px; padding: 0 12px; font-size: 15px; }
  input { min-height: 32px; }
}
</style>
