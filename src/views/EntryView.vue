<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CardImage from '../components/CardImage.vue'
import CardSheet from '../components/CardSheet.vue'
import { binderSpot } from '../lib/binder'
import { cardLabel, cardsForEntry, db, fetchNewCards } from '../lib/data'
import { cachedPrice, valueOf } from '../lib/prices'
import { goal, rarityTag, tierOf, TIERS } from '../lib/rarity'
import { FORM_LABEL } from '../lib/forms'
import { artwork, pad } from '../lib/text'
import type { Card, Owned, NewOwned } from '../lib/types'
import { useCollection } from '../stores/collection'
import { useFollows } from '../stores/follows'

const follows = useFollows()
const route = useRoute()
const router = useRouter()
const col = useCollection()

const entry = computed(() => db.byId.get(route.params.id as string) ?? null)
const showAll = ref(false)
const onlyOwned = ref(false)
/** Filtre des cartes : toutes, les miennes, ou celles à la rareté visée. */
const view = ref<'all' | 'mine' | 'goal'>('all')
watch(view, (v) => (onlyOwned.value = v === 'mine'))
const live = ref<Card[]>([])
const busy = ref(false)
const err = ref('')
// Fiche d'une carte / mode "identifier"
const sheet = ref<Card | null>(null)
const pickFor = ref<Owned | null>(null)

watch(
  entry,
  async (e) => {
    live.value = []
    showAll.value = false
    pickFor.value = null
    if (e) live.value = await fetchNewCards(e.dex)
  },
  { immediate: true },
)

const owned = computed(() => (entry.value ? (col.byEntry.get(entry.value.id) ?? []) : []))
const ownedByCard = computed(() => new Map(owned.value.filter((r) => r.card_id).map((r) => [r.card_id!, r])))
const unknown = computed(() => owned.value.filter((r) => !r.card_id))

const cards = computed(() => {
  if (!entry.value) return []
  let list = cardsForEntry(entry.value, showAll.value, live.value)
  // Les cartes possédées hors filtre de forme restent visibles.
  const ids = new Set(list.map((c) => c.id))
  const extra = cardsForEntry(entry.value, true, live.value).filter((c) => !ids.has(c.id) && ownedByCard.value.has(c.id))
  list = [...extra, ...list]
  const mine = list.filter((c) => ownedByCard.value.has(c.id))
  if (view.value === 'goal') return list.filter((c) => tierOf(c.rarity) >= goal.value).sort((a, b) => tierOf(b.rarity) - tierOf(a.rarity))
  return onlyOwned.value ? mine : [...mine, ...list.filter((c) => !ownedByCard.value.has(c.id))]
})
const hiddenCount = computed(() => (entry.value ? cardsForEntry(entry.value, true, live.value).length - cardsForEntry(entry.value, false, live.value).length : 0))

const hero = computed(() => col.display.get(entry.value?.id ?? ''))
const form = computed(() => (entry.value ? FORM_LABEL[entry.value.form] + (entry.value.variant ? ` ${entry.value.variant}` : '') : ''))

async function run(fn: () => Promise<unknown>) {
  busy.value = true
  err.value = ''
  try {
    await fn()
  } catch (e) {
    err.value = (e as Error).message
  } finally {
    busy.value = false
  }
}

function onCard(c: Card) {
  if (pickFor.value) {
    const row = pickFor.value
    pickFor.value = null
    if (ownedByCard.value.has(c.id)) return run(() => col.remove(row)) // déjà là : on supprime le doublon
    return run(() => col.identify(row, c))
  }
  sheet.value = c
}

const sheetOwned = computed(() => (sheet.value ? (ownedByCard.value.get(sheet.value.id) ?? null) : null))
const add = () => run(() => col.add(entry.value!, sheet.value!))
const remove = () => run(() => col.remove(sheetOwned.value!))
const feature = () => run(() => col.feature(sheetOwned.value!))
const patchOwned = (p: Partial<NewOwned>) => run(() => col.patch(sheetOwned.value!, p))
const addUnknown = () => run(() => col.add(entry.value!, null))

/** Valeur des cartes possédées de ce Pokémon (prix déjà chargés). */
const worth = computed(() => {
  let sum = 0
  let n = 0
  for (const r of owned.value) {
    if (!r.card_id) continue
    const v = valueOf(r, cachedPrice(r.card_id)).value
    if (v != null) (sum += v), n++
  }
  return n ? sum.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: sum >= 100 ? 0 : 2 }) : null
})
const best = computed(() => col.best.get(entry.value?.id ?? '') ?? -1)
const goalLabel = computed(() => TIERS[goal.value].label)
const spot = computed(() => (entry.value ? binderSpot(entry.value.id, (e) => col.display.has(e.id)) : null))
const totalCards = computed(() => (entry.value ? cardsForEntry(entry.value, false, live.value).length : 0))

const back = () => (window.history.state?.back ? router.back() : router.push('/'))

const neighbors = computed(() => {
  const i = db.entries.findIndex((e) => e.id === entry.value?.id)
  return { prev: db.entries[i - 1], next: db.entries[i + 1] }
})
</script>

<template>
  <div v-if="!entry" class="page">
    <p>Pokémon introuvable.</p>
    <RouterLink to="/" class="btn">Retour au Pokédex</RouterLink>
  </div>
  <div v-else class="page entry">
    <header class="banner" :class="{ has: hero?.kind === 'card' }">
      <svg class="ball" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 6.5a3.5 3.5 0 0 1 3.4 2.5H21a9 9 0 0 0-18 0h5.6A3.5 3.5 0 0 1 12 8.5Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
      </svg>
      <div class="bar-top">
        <button class="glass" aria-label="Retour" @click="back">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <RouterLink :to="`/suivis/${entry.dex}`" class="glass wide">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 3h11a1 1 0 0 1 1 1v17l-6.5-4L5 21V4a1 1 0 0 1 1-1Z" /></svg>
          {{ follows.has(entry.dex) ? 'Suivi' : 'Toutes ses cartes' }}
        </RouterLink>
      </div>
      <div class="ident">
        <div class="pills">
          <span>#{{ pad(entry.dex) }}</span>
          <span>Gén. {{ entry.gen }}</span>
          <span v-if="form" class="light">{{ form }}</span>
          <span v-if="best >= goal" class="goal">★ Objectif atteint</span>
          <span v-else-if="best >= 0" class="up">À upgrader · {{ goalLabel }}</span>
        </div>
        <h1>{{ entry.name }}</h1>
      </div>
      <div class="feat card-ratio" :class="{ mine: hero?.kind === 'card' }">
        <CardImage v-if="hero?.kind === 'card'" :src="hero.img" :card-id="hero.cardId" quality="high" :alt="entry.name" />
        <img v-else :src="artwork(entry.dex)" :alt="entry.name" class="art" :class="{ ghost: !hero }" />
      </div>
    </header>

    <div class="stats">
      <div class="stat">
        <span>Possédées</span>
        <b>{{ ownedByCard.size }} <small>/ {{ totalCards }}</small></b>
      </div>
      <div class="stat">
        <span>Valeur</span>
        <b class="gold">{{ worth ?? '—' }}</b>
      </div>
      <RouterLink to="/classeur" class="stat">
        <span>Classeur</span>
        <b>{{ spot ? `p. ${spot.page}` : '—' }}<small v-if="spot"> · case {{ spot.pos }}</small></b>
      </RouterLink>
    </div>

    <div v-for="r in unknown" :key="r.id" class="unk">
      <span>? Carte non identifiée<template v-if="r.raw_ref"> · <b>{{ r.raw_ref }}</b></template><template v-if="r.note"> · {{ r.note }}</template></span>
      <div class="unk-actions">
        <button class="btn small" :class="{ primary: pickFor?.id === r.id }" @click="pickFor = pickFor?.id === r.id ? null : r">
          {{ pickFor?.id === r.id ? 'Annuler' : 'Identifier' }}
        </button>
        <button class="btn small danger" aria-label="Supprimer" @click="run(() => col.remove(r))">✕</button>
      </div>
    </div>
    <button v-if="!unknown.length && !hero" class="btn small block" :disabled="busy" @click="addUnknown">J'en ai une, mais je ne sais pas laquelle</button>
    <p v-if="err" class="error">{{ err }}</p>

    <div v-if="pickFor" class="pickbar">Touche la carte qui correspond à « {{ pickFor.raw_ref || 'ta carte' }} »</div>

    <div class="cards-head">
      <h2>Ses cartes <span class="muted">({{ cards.length }})</span></h2>
      <div class="seg">
        <button :class="{ on: view === 'all' }" @click="view = 'all'">Toutes</button>
        <button :class="{ on: view === 'mine' }" @click="view = 'mine'">À moi</button>
        <button :class="{ on: view === 'goal' }" @click="view = 'goal'">★ Objectif</button>
      </div>
    </div>
    <button v-if="hiddenCount > 0" class="chip more" :class="{ on: showAll }" @click="showAll = !showAll">
      {{ showAll ? 'Seulement cette forme' : `+ ${hiddenCount} cartes des autres formes` }}
    </button>

    <p v-if="!cards.length && view === 'goal'" class="muted">Aucune carte de rareté « {{ goalLabel }} » ou plus pour ce Pokémon (essaie « + cartes des autres formes »).</p>
    <p v-else-if="!cards.length" class="muted">Aucune carte trouvée pour cette forme. <button v-if="hiddenCount" class="chip" @click="showAll = true">Tout afficher</button></p>
    <div class="grid-cards list">
      <button v-for="c in cards" :key="c.id" class="cardbtn" :class="{ have: ownedByCard.has(c.id), picking: pickFor }" @click="onCard(c)">
        <div class="card-ratio" :class="{ mine: ownedByCard.has(c.id) }">
          <CardImage :src="c.img" :fallback="c.fallback" :card-id="c.id" :alt="c.name" />
          <span v-if="ownedByCard.has(c.id)" class="badge-check">{{ ownedByCard.get(c.id)!.featured ? '★' : '✓' }}</span>
          <span v-if="rarityTag(c.rarity)" class="rtag" :class="{ goal: tierOf(c.rarity) >= goal }">{{ rarityTag(c.rarity) }}</span>
        </div>
        <span class="cname">{{ c.name }}</span>
        <span class="cset muted">{{ cardLabel(c).set }} · {{ cardLabel(c).num }}</span>
      </button>
    </div>

    <nav class="neigh">
      <RouterLink v-if="neighbors.prev" :to="`/p/${neighbors.prev.id}`" class="btn small">← {{ neighbors.prev.name }}</RouterLink>
      <span />
      <RouterLink v-if="neighbors.next" :to="`/p/${neighbors.next.id}`" class="btn small">{{ neighbors.next.name }} →</RouterLink>
    </nav>

    <CardSheet
      v-if="sheet"
      :card="sheet"
      :owned="sheetOwned"
      @close="sheet = null"
      @add="add"
      @remove="remove"
      @feature="feature"
      @patch="patchOwned"
    />
  </div>
</template>

<style scoped>
.entry {
  padding-top: 0;
}
/* Bandeau */
.banner {
  position: relative;
  margin: 0 -16px;
  padding: calc(var(--safe-t) + 14px) 16px 28px;
  min-height: 250px;
  color: #fff;
  overflow: hidden;
  background:
    radial-gradient(120% 90% at 85% 0%, #ff5a46 0%, transparent 55%),
    linear-gradient(160deg, #c8281b 0%, #7a1810 60%, #3a0d09 100%);
}
@media (min-width: 700px) {
  .banner {
    margin: 12px 0 0;
    border-radius: 22px;
  }
}
.ball {
  position: absolute;
  right: -70px;
  top: -50px;
  width: 300px;
  color: #fff;
  opacity: 0.1;
}
.bar-top {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.glass {
  min-width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 0;
  border-radius: 14px;
  background: #00000040;
  color: #fff;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
}
.glass.wide {
  padding: 0 14px;
}
.ident {
  position: absolute;
  left: 16px;
  right: 150px;
  bottom: 26px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ident h1 {
  margin: 0;
  font-size: 2.2rem;
  line-height: 1.05;
  overflow-wrap: anywhere;
}
.pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.75rem;
  font-weight: 700;
}
.pills span {
  padding: 4px 10px;
  border-radius: 99px;
  background: #00000045;
}
.pills .goal {
  background: var(--gold);
  color: #1a1400;
}
.pills .up {
  background: #ffffffe6;
  color: #7a5200;
}
.pills .light {
  background: #ffffffe6;
  color: #b8321c;
}
.feat {
  position: absolute;
  right: 18px;
  bottom: -6px;
  width: 124px;
  transform: rotate(4deg);
  background: #ffffff1a;
  box-shadow: 0 18px 40px #0009;
}
.feat.mine {
  box-shadow:
    0 0 0 2px var(--gold),
    0 18px 40px #0009;
}
.art {
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 12%;
}
.art.ghost {
  filter: brightness(0) invert(1);
  opacity: 0.35;
}

/* Chiffres clés */
.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 16px 0 12px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  min-width: 0;
}
.stat span {
  font-size: 0.72rem;
  color: var(--muted);
}
.stat b {
  font-family: var(--font-title);
  font-size: 1.2rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat small {
  font-size: 0.75rem;
  color: var(--muted);
  font-weight: 600;
}

.unk {
  background: var(--surface);
  border: 1px solid var(--warn);
  border-radius: 14px;
  padding: 10px 12px;
  font-size: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 8px;
}
.unk-actions {
  display: flex;
  gap: 6px;
}
.unk-actions .btn:first-child {
  flex: 1;
}
.pickbar {
  position: sticky;
  top: calc(var(--safe-t) + 8px);
  z-index: 5;
  background: var(--warn);
  color: #000;
  font-weight: 700;
  padding: 10px 14px;
  border-radius: 12px;
  margin: 8px 0;
}
.cards-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 22px 0 10px;
}
.cards-head h2 {
  margin: 0;
}
.cards-head .seg {
  flex: 0 1 auto;
  min-width: 0;
}
.more {
  margin-bottom: 12px;
}
.list {
  margin-top: 4px;
}
.cardbtn {
  all: unset;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.cardbtn .card-ratio {
  transition: transform 0.12s;
}
.cardbtn:active .card-ratio {
  transform: scale(0.97);
}
.cardbtn.picking .card-ratio {
  outline: 2px solid var(--warn);
  outline-offset: 2px;
}
.cname {
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cset {
  font-size: 0.7rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.neigh {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 28px;
}
.neigh .btn {
  max-width: 48%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.error {
  color: var(--danger);
}
</style>
