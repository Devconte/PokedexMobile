<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import CardImage from '../components/CardImage.vue'
import { db } from '../lib/data'
import { FORM_LABEL } from '../lib/forms'
import { artwork, compact, pad } from '../lib/text'
import type { Entry } from '../lib/types'
import { useCollection } from '../stores/collection'

const col = useCollection()

// ---------- Réglages (gardés sur le téléphone) ----------
const LAYOUTS = { 4: [2, 2], 9: [3, 3], 12: [3, 4], 16: [4, 4] } as const
type Slots = keyof typeof LAYOUTS
interface Settings {
  slots: Slots
  forms: boolean
  onlyOwned: boolean
  /** Chaque génération commence sur une nouvelle page. */
  byGen: boolean
  skip: number
  page: number
}
const LS_KEY = 'pokedex-tcg:binder'
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}') as Partial<Settings>
  } catch {
    return {}
  }
})()
const s = ref<Settings>({ slots: 9, forms: true, onlyOwned: false, byGen: false, skip: 0, page: 1, ...saved })
watch(s, (v) => localStorage.setItem(LS_KEY, JSON.stringify(v)), { deep: true })
const showSettings = ref(!saved.slots)

// ---------- Rangement ----------
/** Cases du classeur, dans l'ordre du Pokédex. null = case laissée vide au début. */
const per = computed(() => Number(s.value.slots))
const slots = computed<(Entry | null)[]>(() => {
  const list = db.entries.filter((e) => (s.value.forms || e.form === 'base') && (!s.value.onlyOwned || col.display.has(e.id)))
  const out: (Entry | null)[] = Array<null>(Math.max(0, s.value.skip | 0)).fill(null)
  let gen = 0
  for (const e of list) {
    // Nouvelle génération : on complète la page en cours avec des cases vides.
    if (s.value.byGen && e.gen !== gen && gen) while (out.length % per.value) out.push(null)
    gen = e.gen
    out.push(e)
  }
  return out
})
/** Première page de chaque génération, pour y sauter directement. */
const genStarts = computed(() => {
  const m = new Map<number, number>()
  slots.value.forEach((e, i) => e && !m.has(e.gen) && m.set(e.gen, Math.floor(i / per.value) + 1))
  return [...m]
})
const gensOn = (p: number) => [...new Set(slots.value.slice((p - 1) * per.value, p * per.value).filter(Boolean).map((e) => e!.gen))]
const [cols, rows] = [computed(() => LAYOUTS[s.value.slots][0]), computed(() => LAYOUTS[s.value.slots][1])]
const pages = computed(() => Math.max(1, Math.ceil(slots.value.length / per.value)))
watch(pages, (n) => (s.value.page = Math.min(Math.max(1, s.value.page), n)), { immediate: true })

/** Sur grand écran on voit la double page (1-2, 3-4…), sur téléphone une page à la fois. */
const wide = ref(window.matchMedia('(min-width: 760px)').matches)
window.matchMedia('(min-width: 760px)').addEventListener('change', (e) => (wide.value = e.matches))
const step = computed(() => (wide.value ? 2 : 1))
const shown = computed(() => {
  const first = wide.value ? s.value.page - ((s.value.page - 1) % 2) : s.value.page
  return [first, first + 1].slice(0, step.value).filter((p) => p <= pages.value)
})
const pageSlots = (p: number) => {
  const out = slots.value.slice((p - 1) * per.value, p * per.value)
  while (out.length < per.value) out.push(null)
  return out
}
const go = (d: number) => (s.value.page = Math.min(pages.value, Math.max(1, shown.value[0] + d * step.value)))
const sheetOf = (p: number) => `feuille ${Math.ceil(p / 2)}, ${p % 2 ? 'recto' : 'verso'}`

// Glisser à gauche / à droite pour tourner les pages.
let x0: number | null = null
const touchStart = (e: TouchEvent) => (x0 = e.touches[0].clientX)
function touchEnd(e: TouchEvent) {
  if (x0 === null) return
  const dx = e.changedTouches[0].clientX - x0
  x0 = null
  if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
}

// ---------- Recherche ----------
const q = ref('')
const found = ref<string | null>(null)
const results = computed(() => {
  const t = compact(q.value)
  if (!t) return []
  const num = /^\d+$/.test(q.value.trim()) ? +q.value.trim() : null
  const out: { e: Entry; page: number; pos: number }[] = []
  slots.value.forEach((e, i) => {
    if (!e) return
    if (num !== null ? e.dex !== num : !(compact(e.name) + compact(e.species ?? '')).includes(t)) return
    out.push({ e, page: Math.floor(i / per.value) + 1, pos: (i % per.value) + 1 })
  })
  return out.slice(0, 8)
})
const where = (pos: number) => `ligne ${Math.ceil(pos / cols.value)}, colonne ${((pos - 1) % cols.value) + 1}`
async function jump(r: { e: Entry; page: number }) {
  s.value.page = r.page
  found.value = r.e.id
  q.value = ''
  await nextTick()
  document.getElementById(`slot-${r.e.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => found.value === r.e.id && (found.value = null), 4000)
}

const owned = computed(() => slots.value.filter((e) => e && col.display.has(e.id)).length)
const total = computed(() => slots.value.filter(Boolean).length)
const formLabel = (e: Entry) => FORM_LABEL[e.form] + (e.variant ? ` ${e.variant}` : '')
</script>

<template>
  <div class="page">
    <div class="head">
      <h1>Mon classeur</h1>
      <button class="btn small" @click="showSettings = !showSettings">{{ showSettings ? 'Fermer' : 'Réglages' }}</button>
    </div>

    <div v-if="showSettings" class="card-panel settings">
      <div class="set">
        <span class="muted small">Cases par page</span>
        <div class="chips">
          <button v-for="n in [4, 9, 12, 16] as const" :key="n" class="chip" :class="{ on: s.slots === n }" @click="s.slots = n">
            {{ n }} <span class="muted">({{ LAYOUTS[n][0] }}×{{ LAYOUTS[n][1] }})</span>
          </button>
        </div>
      </div>
      <label class="check"><input v-model="s.forms" type="checkbox" /> Les formes (Méga, Alola…) ont leur propre case</label>
      <label class="check"><input v-model="s.byGen" type="checkbox" /> Chaque génération commence sur une nouvelle page</label>
      <label class="check"><input v-model="s.onlyOwned" type="checkbox" /> Seulement mes cartes, sans cases vides pour les manquants</label>
      <label class="check">
        Cases vides au début du classeur
        <input v-model.number="s.skip" class="input num" type="number" min="0" max="99" />
      </label>
      <p class="muted small">Les Pokémon sont rangés dans l'ordre de ton Pokédex. Règle ces options pour que l'appli colle à ton vrai classeur.</p>
    </div>

    <input v-model="q" class="input" type="search" placeholder="Où est… ? nom ou n°" enterkeyhint="search" />
    <div v-if="q" class="results">
      <p v-if="!results.length" class="muted small">Pas dans le classeur avec ces réglages.</p>
      <button v-for="r in results" :key="r.e.id" class="res" @click="jump(r)">
        <img :src="artwork(r.e.dex)" alt="" loading="lazy" />
        <span class="rname">{{ r.e.name }} <span class="muted small">#{{ pad(r.e.dex) }}</span></span>
        <span class="rwhere"><b>Page {{ r.page }}</b> · case {{ r.pos }}<br /><span class="muted small">{{ where(r.pos) }}</span></span>
      </button>
    </div>

    <div class="chips gens">
      <button
        v-for="[g, p] in genStarts"
        :key="g"
        class="chip"
        :class="{ on: shown.some((x) => gensOn(x).includes(g)) }"
        @click="s.page = p"
      >
        Gén. {{ g }}
      </button>
    </div>

    <div class="pager">
      <button class="btn" :disabled="shown[0] <= 1" aria-label="Page précédente" @click="go(-1)">‹</button>
      <div class="pinfo">
        <b>Page {{ shown.join('-') }}</b> / {{ pages }}
        <span class="muted small">{{ owned }} / {{ total }} cartes rangées</span>
      </div>
      <button class="btn" :disabled="shown[shown.length - 1] >= pages" aria-label="Page suivante" @click="go(1)">›</button>
    </div>

    <div class="spread" @touchstart.passive="touchStart" @touchend="touchEnd">
      <section v-for="p in shown" :key="p" class="sheet">
        <div class="grid" :style="{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, auto)` }">
          <template v-for="(e, i) in pageSlots(p)" :key="i">
            <RouterLink v-if="e" :id="`slot-${e.id}`" :to="`/p/${e.id}`" class="slot card-ratio" :class="{ hit: found === e.id }">
              <CardImage
                v-if="col.display.get(e.id)?.kind === 'card'"
                :src="(col.display.get(e.id) as { img: string | null }).img"
                :card-id="(col.display.get(e.id) as { cardId: string | null }).cardId"
                :alt="e.name"
              />
              <div v-else class="empty" :class="{ unknown: col.display.get(e.id)?.kind === 'unknown' }">
                <img :src="artwork(e.dex)" alt="" loading="lazy" />
                <span class="ename">{{ e.name }}</span>
                <span class="edex">#{{ pad(e.dex) }}<template v-if="e.form !== 'base'"> · {{ formLabel(e) }}</template></span>
              </div>
            </RouterLink>
            <div v-else class="slot card-ratio blank" />
          </template>
        </div>
        <p class="pnum muted small">Page {{ p }} · {{ sheetOf(p) }}<template v-if="gensOn(p).length"> · Gén. {{ gensOn(p).join('-') }}</template></p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.settings {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 8px 0 12px;
}
.settings p {
  margin: 0;
}
.set {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;
}
.num {
  width: 70px;
}
.results {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
}
.res {
  display: grid;
  grid-template-columns: 40px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--surface-2);
  text-align: left;
  color: inherit;
  border: 0;
  font: inherit;
}
.res img {
  width: 40px;
  height: 40px;
  object-fit: contain;
}
.rwhere {
  text-align: right;
  font-size: 0.85rem;
}
.gens {
  margin-top: 12px;
}
.pager {
  display: grid;
  grid-template-columns: 48px 1fr 48px;
  align-items: center;
  gap: 8px;
  margin: 14px 0 10px;
}
.pager .btn {
  font-size: 1.4rem;
  padding: 4px 0;
}
.pinfo {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.3;
}
.spread {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 14px;
  touch-action: pan-y;
}
.sheet {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 10px;
  min-width: 0;
}
.grid {
  display: grid;
  gap: 8px;
}
.slot {
  border-radius: 8px;
  overflow: hidden;
  background: var(--surface-2);
  border: 1px solid var(--line);
  min-width: 0;
}
.slot.hit {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
  animation: pulse 0.9s ease-in-out 3;
}
@keyframes pulse {
  50% {
    transform: scale(1.06);
  }
}
.blank {
  border-style: dashed;
  opacity: 0.4;
}
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 6px;
  text-align: center;
}
.empty img {
  width: 70%;
  aspect-ratio: 1;
  object-fit: contain;
  filter: grayscale(1) brightness(0.55);
  opacity: 0.45;
}
.empty.unknown img {
  filter: none;
  opacity: 0.8;
}
.ename {
  font-size: 0.68rem;
  font-weight: 600;
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  white-space: nowrap;
}
.edex {
  font-size: 0.6rem;
  color: var(--muted);
}
.pnum {
  text-align: center;
  margin: 8px 0 0;
}
</style>
