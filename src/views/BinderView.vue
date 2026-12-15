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
/** Sens de la dernière page tournée, pour l'animation. */
const dir = ref<'next' | 'prev'>('next')
watch(
  () => shown.value[0],
  (n, o) => (dir.value = n >= (o ?? 0) ? 'next' : 'prev'),
)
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
const pct = computed(() => (total.value ? Math.round((owned.value / total.value) * 100) : 0))
const pageOwned = (p: number) => pageSlots(p).filter((e) => e && col.display.has(e.id)).length
const pageFilled = (p: number) => pageSlots(p).filter(Boolean).length
const cardOf = (e: Entry) => {
  const d = col.display.get(e.id)
  return d?.kind === 'card' ? d : null
}
</script>

<template>
  <div class="page binder-page">
    <!-- En-tête -->
    <header class="top">
      <div>
        <h1>Mon classeur</h1>
        <p class="muted small sub">{{ owned }} / {{ total }} cartes rangées · {{ pct }}%</p>
      </div>
      <button class="icon-btn" aria-label="Réglages du classeur" @click="showSettings = true">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            fill="currentColor"
            d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.7 1.7 1l.3 2.5h4l.4-2.5c.6-.3 1.2-.6 1.7-1l2.4 1 2-3.4-2.1-1.6ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"
            transform="translate(-1 0)"
          />
        </svg>
      </button>
    </header>

    <!-- Recherche -->
    <div class="search">
      <svg class="sicon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" />
      </svg>
      <input v-model="q" class="input sinput" type="search" placeholder="Où est… ? nom ou n°" enterkeyhint="search" />
      <div v-if="q" class="results">
        <p v-if="!results.length" class="muted small none">Pas dans le classeur avec ces réglages.</p>
        <button v-for="r in results" :key="r.e.id" class="res" @click="jump(r)">
          <img :src="artwork(r.e.dex)" alt="" loading="lazy" />
          <span class="rname">
            {{ r.e.name }}
            <span class="muted small">#{{ pad(r.e.dex) }}</span>
          </span>
          <span class="rwhere">
            <b>Page {{ r.page }}</b>
            <span class="muted small">case {{ r.pos }} · {{ where(r.pos) }}</span>
          </span>
        </button>
      </div>
    </div>

    <!-- Générations -->
    <div class="chips gens">
      <button v-for="[g, p] in genStarts" :key="g" class="chip" :class="{ on: shown.some((x) => gensOn(x).includes(g)) }" @click="s.page = p">
        Gén. {{ g }}
      </button>
    </div>

    <!-- Le classeur -->
    <div class="binder" :class="{ spread: shown.length > 1 }" @touchstart.passive="touchStart" @touchend="touchEnd">
      <Transition :name="dir" mode="out-in">
        <div :key="shown[0]" class="leaves">
          <section v-for="(p, li) in shown" :key="p" class="leaf" :class="shown.length > 1 ? (li === 0 ? 'left' : 'right') : p % 2 ? 'right' : 'left'">
            <div class="rings" aria-hidden="true"><i /><i /><i /></div>
            <div class="grid" :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, auto)` }">
              <template v-for="(e, i) in pageSlots(p)" :key="i">
                <RouterLink v-if="e" :id="`slot-${e.id}`" :to="`/p/${e.id}`" class="pocket" :class="{ hit: found === e.id, has: cardOf(e) }">
                  <CardImage v-if="cardOf(e)" :src="cardOf(e)!.img" :card-id="cardOf(e)!.cardId" :alt="e.name" />
                  <div v-else class="ghost">
                    <img :src="artwork(e.dex)" alt="" loading="lazy" />
                    <span class="gname">{{ e.name }}</span>
                  </div>
                  <span class="tag">{{ e.form !== 'base' ? `#${pad(e.dex)} · ${formLabel(e)}` : `#${pad(e.dex)}` }}</span>
                  <span v-if="col.display.get(e.id)?.kind === 'unknown'" class="q" title="Carte à identifier">?</span>
                </RouterLink>
                <div v-else class="pocket blank" />
              </template>
            </div>
            <footer class="lfoot">
              <span>Page {{ p }}</span>
              <span class="muted">{{ sheetOf(p) }}<template v-if="gensOn(p).length"> · Gén. {{ gensOn(p).join('-') }}</template></span>
              <span class="muted">{{ pageOwned(p) }}/{{ pageFilled(p) }}</span>
            </footer>
          </section>
        </div>
      </Transition>
    </div>

    <!-- Navigation -->
    <div class="pager">
      <button class="nav-btn" :disabled="shown[0] <= 1" aria-label="Page précédente" @click="go(-1)">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z" /></svg>
      </button>
      <div class="scrub">
        <input v-model.number="s.page" type="range" min="1" :max="pages" step="1" aria-label="Aller à la page" />
        <span class="small"><b>{{ shown.join('-') }}</b> <span class="muted">/ {{ pages }}</span></span>
      </div>
      <button class="nav-btn" :disabled="shown[shown.length - 1] >= pages" aria-label="Page suivante" @click="go(1)">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8.6 18.6 10 20l8-8-8-8-1.4 1.4 6.6 6.6z" /></svg>
      </button>
    </div>

    <!-- Réglages -->
    <Transition name="fade">
      <div v-if="showSettings" class="backdrop" @click.self="showSettings = false">
        <div class="sheet" role="dialog" aria-label="Réglages du classeur">
          <div class="grab" />
          <h2>Mon vrai classeur</h2>
          <p class="muted small">Règle ces options pour que l'appli colle à ton classeur. Les Pokémon sont rangés dans l'ordre de ton Pokédex.</p>

          <span class="label">Cases par page</span>
          <div class="layouts">
            <button v-for="n in [4, 9, 12, 16] as const" :key="n" class="layout" :class="{ on: s.slots === n }" @click="s.slots = n">
              <span class="mini" :style="{ gridTemplateColumns: `repeat(${LAYOUTS[n][0]}, 1fr)` }"><i v-for="k in n" :key="k" /></span>
              <b>{{ n }}</b>
            </button>
          </div>

          <label class="toggle">
            <span><b>Formes à part</b><span class="muted small">Méga, Alola… ont leur propre case</span></span>
            <input v-model="s.forms" type="checkbox" />
          </label>
          <label class="toggle">
            <span><b>Une génération par page</b><span class="muted small">Chaque génération commence sur une nouvelle page</span></span>
            <input v-model="s.byGen" type="checkbox" />
          </label>
          <label class="toggle">
            <span><b>Seulement mes cartes</b><span class="muted small">Pas de case réservée aux manquants</span></span>
            <input v-model="s.onlyOwned" type="checkbox" />
          </label>
          <label class="toggle">
            <span><b>Cases vides au début</b><span class="muted small">Pour décaler si ton classeur commence autrement</span></span>
            <input v-model.number="s.skip" class="input num" type="number" min="0" max="99" inputmode="numeric" />
          </label>

          <button class="btn primary block" @click="showSettings = false">C'est bon</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* Couleurs propres au classeur (objet "physique", identique en thème clair et sombre). */
.binder-page {
  --cover: #23262f;
  --cover-2: #1a1c23;
  --leaf: #101217;
  --pocket: #191c23;
  --pocket-line: #ffffff14;
}

/* ---------- En-tête ---------- */
.top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sub {
  margin: 0;
}
.icon-btn {
  flex: none;
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  cursor: pointer;
}

/* ---------- Recherche ---------- */
.search {
  position: relative;
  margin-top: 12px;
}
.sicon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--muted);
  pointer-events: none;
}
.sinput {
  padding-left: 38px;
}
.results {
  position: absolute;
  z-index: 15;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 16px 40px #0007;
}
.none {
  margin: 8px;
}
.res {
  display: grid;
  grid-template-columns: 40px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 10px;
  background: none;
  border: 0;
  text-align: left;
  cursor: pointer;
}
.res:hover,
.res:focus-visible {
  background: var(--surface-2);
}
.res img {
  width: 40px;
  height: 40px;
  object-fit: contain;
}
.rname {
  min-width: 0;
  font-weight: 600;
}
.rwhere {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
  line-height: 1.25;
}

.gens {
  margin: 12px -16px 0;
  padding: 0 16px 2px;
}

/* ---------- Le classeur ---------- */
.binder {
  max-width: 100%;
  margin-top: 14px;
  padding: 12px;
  border-radius: 18px;
  background:
    radial-gradient(120% 80% at 20% 0%, #ffffff0d, transparent 60%),
    linear-gradient(160deg, var(--cover), var(--cover-2));
  box-shadow:
    inset 0 0 0 1px #ffffff10,
    inset 0 0 0 6px var(--cover-2),
    inset 0 0 0 7px #ffffff0a,
    0 18px 40px #0006;
  overflow: hidden;
  touch-action: pan-y;
}
.leaves {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
  gap: 4px;
}
.leaf {
  position: relative;
  min-width: 0;
  padding: 12px 12px 8px 30px;
  border-radius: 10px;
  background: linear-gradient(180deg, #ffffff06, transparent 30%), var(--leaf);
  box-shadow: inset 0 0 0 1px #ffffff0c;
}
.leaf.left {
  padding: 12px 30px 8px 12px;
}
.spread .leaf.left {
  border-radius: 10px 4px 4px 10px;
  box-shadow:
    inset 0 0 0 1px #ffffff0c,
    inset -18px 0 24px -18px #000;
}
.spread .leaf.right {
  border-radius: 4px 10px 10px 4px;
  box-shadow:
    inset 0 0 0 1px #ffffff0c,
    inset 18px 0 24px -18px #000;
}

/* Anneaux du classeur, côté reliure. */
.rings {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 8px;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  padding: 18% 0;
}
.leaf.left .rings {
  left: auto;
  right: 8px;
}
.rings i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #05060a;
  box-shadow:
    inset 0 2px 3px #000,
    0 1px 0 #ffffff14;
}

.grid {
  display: grid;
  gap: 8px;
}

/* Pochettes en plastique */
.pocket {
  position: relative;
  aspect-ratio: 63 / 88;
  border-radius: 7px;
  overflow: hidden;
  min-width: 0;
  background: var(--pocket);
  box-shadow:
    inset 0 0 0 1px var(--pocket-line),
    inset 0 6px 14px #0008;
  transition: transform 0.15s ease;
}
.pocket::after {
  /* Reflet de la pochette */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  background: linear-gradient(118deg, #ffffff26 0%, #ffffff08 22%, transparent 40%, transparent 72%, #ffffff0d 100%);
  box-shadow: inset 0 0 0 1px #ffffff1a;
}
.pocket.has {
  box-shadow: 0 3px 10px #0009;
}
.pocket:active {
  transform: scale(0.97);
}
.pocket :deep(.cimg) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ghost {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 8px 6px 20px;
}
.ghost img {
  width: 72%;
  aspect-ratio: 1;
  object-fit: contain;
  filter: brightness(0) invert(1);
  opacity: 0.09;
}
.gname {
  max-width: 100%;
  font-size: 0.66rem;
  font-weight: 600;
  color: #c9cddA;
  opacity: 0.7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tag {
  position: absolute;
  left: 4px;
  bottom: 4px;
  max-width: calc(100% - 8px);
  padding: 1px 6px;
  border-radius: 99px;
  background: #000000b3;
  color: #fff;
  font-size: 0.58rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  z-index: 1;
}
.q {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--warn);
  color: #000;
  font-weight: 800;
  font-size: 0.75rem;
  display: grid;
  place-items: center;
  z-index: 1;
}
.blank {
  background: repeating-linear-gradient(135deg, #ffffff05 0 6px, transparent 6px 12px), var(--pocket);
  opacity: 0.6;
}
.hit {
  z-index: 2;
  box-shadow:
    0 0 0 3px var(--accent),
    0 0 28px 6px var(--accent);
  animation: pop 0.8s ease-in-out 3;
}
@keyframes pop {
  50% {
    transform: scale(1.07);
  }
}

.lfoot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 2px 8px;
  min-width: 0;
  margin-top: 8px;
  font-size: 0.7rem;
  color: #e6e8ef;
  font-variant-numeric: tabular-nums;
}
.lfoot .muted {
  color: #8b91a3;
}

/* Animation : on tourne la page */
.next-enter-active,
.next-leave-active,
.prev-enter-active,
.prev-leave-active {
  transition:
    transform 0.22s ease,
    opacity 0.22s ease;
}
.next-enter-from,
.prev-leave-to {
  transform: translateX(28px);
  opacity: 0;
}
.next-leave-to,
.prev-enter-from {
  transform: translateX(-28px);
  opacity: 0;
}

/* ---------- Navigation ---------- */
.pager {
  position: sticky;
  bottom: calc(var(--nav-h) + var(--safe-b) + 10px);
  z-index: 10;
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  padding: 6px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  backdrop-filter: blur(10px);
  border: 1px solid var(--line);
  box-shadow: 0 10px 30px #0005;
}
.nav-btn {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  border: 0;
  background: var(--surface-2);
  cursor: pointer;
}
.nav-btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.scrub {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
}
.scrub input {
  width: 100%;
  accent-color: var(--accent);
}

/* ---------- Réglages ---------- */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: #000a;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.sheet {
  width: 100%;
  max-width: 520px;
  max-height: 92dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px 18px calc(18px + var(--safe-b));
  background: var(--surface);
  border-radius: 20px 20px 0 0;
}
@media (min-width: 700px) {
  .backdrop {
    align-items: center;
  }
  .sheet {
    border-radius: 20px;
  }
}
.grab {
  width: 40px;
  height: 4px;
  border-radius: 4px;
  background: var(--line);
  margin: 0 auto 4px;
}
.sheet h2 {
  margin: 0;
}
.sheet p {
  margin: -6px 0 0;
}
.label {
  font-weight: 600;
  font-size: 0.9rem;
}
.layouts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.layout {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 6px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface-2);
  cursor: pointer;
}
.layout.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.mini {
  display: grid;
  gap: 2px;
  width: 34px;
}
.mini i {
  aspect-ratio: 63 / 88;
  border-radius: 2px;
  background: var(--muted);
  opacity: 0.55;
}
.layout.on .mini i {
  background: var(--accent);
  opacity: 0.9;
}
.toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
  cursor: pointer;
}
.toggle > span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.toggle input[type='checkbox'] {
  appearance: none;
  flex: none;
  width: 46px;
  height: 28px;
  border-radius: 99px;
  background: var(--line);
  position: relative;
  cursor: pointer;
  transition: background 0.15s;
}
.toggle input[type='checkbox']::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s;
}
.toggle input[type='checkbox']:checked {
  background: var(--accent);
}
.toggle input[type='checkbox']:checked::after {
  transform: translateX(18px);
}
.num {
  width: 72px;
  text-align: center;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
