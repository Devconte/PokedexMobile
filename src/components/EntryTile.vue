<script setup lang="ts">
import { computed } from 'vue'
import CardImage from './CardImage.vue'
import { useCollection } from '../stores/collection'
import { FORM_LABEL } from '../lib/forms'
import { goal } from '../lib/rarity'
import { artwork, pad } from '../lib/text'
import type { Entry } from '../lib/types'

const props = defineProps<{ entry: Entry }>()
const col = useCollection()
const display = computed(() => col.display.get(props.entry.id) ?? null)
const reached = computed(() => (col.best.get(props.entry.id) ?? -1) >= goal.value)
const form = computed(() => FORM_LABEL[props.entry.form] + (props.entry.variant ? ` ${props.entry.variant}` : ''))
</script>

<template>
  <RouterLink :to="`/p/${entry.id}`" class="tile" :class="{ owned: display }">
    <div class="card-ratio thumb" :class="{ mine: display?.kind === 'card' }">
      <CardImage v-if="display?.kind === 'card'" :src="display.img" :card-id="display.cardId" :alt="entry.name" />
      <img v-else :src="artwork(entry.dex)" :alt="entry.name" loading="lazy" class="art" :class="{ ghost: !display }" />
      <span v-if="display?.kind === 'card' && reached" class="badge-check" title="Objectif de rareté atteint" aria-label="Objectif de rareté atteint">★</span>
      <span v-else-if="display?.kind === 'card'" class="badge-check up" title="Possédée, rareté à améliorer" aria-label="Possédée, rareté à améliorer">✓</span>
      <span v-else-if="display?.kind === 'unknown'" class="unk" title="Carte à identifier">?</span>
      <span v-if="form" class="form">{{ form }}</span>
    </div>
    <div class="meta">
      <span class="num">#{{ pad(entry.dex) }} · Gén. {{ entry.gen }}</span>
      <span class="name">{{ entry.name }}</span>
    </div>
  </RouterLink>
</template>

<style scoped>
.tile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.thumb {
  background: var(--ghost);
  box-shadow: inset 0 0 0 1px var(--line);
  transition: transform 0.12s;
}
.tile:active .thumb {
  transform: scale(0.97);
}
.art {
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 16% 10%;
}
/* Manquant : silhouette du Pokémon */
.art.ghost {
  filter: brightness(0);
  opacity: 0.16;
}
:root[data-theme='dark'] .art.ghost,
:root:not([data-theme]) .art.ghost {
  filter: brightness(0) invert(1);
  opacity: 0.1;
}
@media (prefers-color-scheme: light) {
  :root:not([data-theme]) .art.ghost {
    filter: brightness(0);
    opacity: 0.16;
  }
}
.up {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 0 0 1.5px var(--gold), 0 2px 6px #0006;
}
.unk {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--warn);
  color: #000;
  font-weight: 800;
  font-size: 0.8rem;
  display: grid;
  place-items: center;
}
.form {
  position: absolute;
  left: 5px;
  bottom: 5px;
  font-size: 0.62rem;
  font-weight: 700;
  background: #000000b3;
  color: #fff;
  padding: 2px 7px;
  border-radius: 99px;
}
.meta {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  min-width: 0;
}
.num {
  font-size: 0.68rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
.name {
  font-size: 0.8rem;
  font-weight: 600;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.tile:not(.owned) .name {
  color: var(--faint);
}
</style>
