<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import EntryTile from '../components/EntryTile.vue'
import { db } from '../lib/data'
import { cachedPrice, valueOf } from '../lib/prices'
import { goal } from '../lib/rarity'
import { compact } from '../lib/text'
import type { Entry } from '../lib/types'
import { useCollection } from '../stores/collection'

const col = useCollection()
const q = ref('')
const status = ref<'all' | 'owned' | 'missing' | 'upgrade' | 'unknown'>('all')
const gen = ref(0)
const forms = ref(true)
const route = useRoute()
watch(
  () => route.query.f,
  (f) => {
    if (f === 'unknown') status.value = 'unknown'
    if (f === 'upgrade') status.value = 'upgrade'
  },
  { immediate: true },
)

const gens = [...new Set(db.entries.map((e) => e.gen))].sort((a, b) => a - b)
const indexed = db.entries.map((e) => ({ e, key: compact(e.name) + ' ' + compact(e.species ?? '') }))

const filtered = computed(() => {
  const s = compact(q.value)
  const num = /^\d+$/.test(q.value.trim()) ? +q.value.trim() : null
  return indexed
    .filter(({ e, key }) => {
      if (gen.value && e.gen !== gen.value) return false
      if (!forms.value && e.form !== 'base') return false
      const d = col.display.get(e.id)
      if (status.value === 'owned' && !d) return false
      if (status.value === 'missing' && d) return false
      if (status.value === 'unknown' && d?.kind !== 'unknown') return false
      // À upgrader : une carte possédée, mais pas encore à la rareté visée
      if (status.value === 'upgrade' && (d?.kind !== 'card' || (col.best.get(e.id) ?? -1) >= goal.value)) return false
      if (num !== null) return e.dex === num
      return !s || key.includes(s)
    })
    .map((x) => x.e)
})

const owned = computed(() => db.entries.filter((e) => col.display.has(e.id)).length)
const pct = computed(() => Math.round((owned.value / db.entries.length) * 1000) / 10)
const REGIONS = ['', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unys', 'Kalos', 'Alola', 'Galar', 'Paldea']
/** Les cases regroupées par génération, chacune avec sa progression. */
const sections = computed(() => {
  const out: { gen: number; region: string; list: Entry[]; owned: number; total: number }[] = []
  for (const e of filtered.value) {
    let sec = out[out.length - 1]
    if (!sec || sec.gen !== e.gen) out.push((sec = { gen: e.gen, region: REGIONS[e.gen] ?? '', list: [], owned: 0, total: 0 }))
    sec.list.push(e)
  }
  for (const sec of out) {
    const all = db.entries.filter((e) => e.gen === sec.gen && (forms.value || e.form === 'base'))
    sec.total = all.length
    sec.owned = all.filter((e) => col.display.has(e.id)).length
  }
  return out
})
/** Valeur de la collection, d'après les prix déjà chargés (onglet Stats). */
const value = computed(() => {
  let sum = 0
  let n = 0
  for (const r of col.rows) {
    if (!r.card_id) continue
    const v = valueOf(r, cachedPrice(r.card_id)).value
    if (v != null) (sum += v), n++
  }
  return n ? sum.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) : null
})
const unknownCount = computed(() => [...col.display.values()].filter((d) => d.kind === 'unknown').length)
</script>

<template>
  <div class="page">
    <header class="head">
      <div class="row">
        <div>
          <span class="eyebrow">Ma collection</span>
          <h1>Pokédex</h1>
        </div>
        <div class="ring" :style="{ '--p': pct }"><span>{{ Math.round(pct) }}%</span></div>
      </div>
      <div class="sub">
        <span><b>{{ owned }}</b> / {{ db.entries.length }} cases</span>
        <RouterLink v-if="value" to="/stats" class="val">Valeur <b class="gold">{{ value }}</b></RouterLink>
      </div>

      <div class="tools">
        <div class="search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input v-model="q" class="input" type="search" placeholder="Pokémon ou n°" aria-label="Rechercher un Pokémon" enterkeyhint="search" />
        </div>
        <RouterLink to="/classeur" class="icon-btn" aria-label="Mon classeur" title="Mon classeur">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2Z" /><path d="M5 18a2 2 0 0 1 2-2h12" /></svg>
        </RouterLink>
      </div>

      <div class="seg">
        <button :class="{ on: status === 'all' }" @click="status = 'all'">Tous</button>
        <button :class="{ on: status === 'owned' }" @click="status = 'owned'">Possédés</button>
        <button :class="{ on: status === 'missing' }" @click="status = 'missing'">Manquants</button>
        <button :class="{ on: status === 'upgrade' }" @click="status = 'upgrade'">À upgrader</button>
        <button v-if="unknownCount" :class="{ on: status === 'unknown' }" @click="status = 'unknown'">? {{ unknownCount }}</button>
      </div>
      <div class="chips">
        <button class="chip" :class="{ on: gen === 0 }" @click="gen = 0">Toutes</button>
        <button v-for="g in gens" :key="g" class="chip" :class="{ on: gen === g }" @click="gen = g">Gén. {{ g }}</button>
        <button class="chip" :class="{ on: forms }" @click="forms = !forms">Formes</button>
      </div>
    </header>

    <p v-if="col.error" class="muted">Erreur de chargement de la collection : {{ col.error }}</p>
    <p v-if="!filtered.length" class="muted">Aucun Pokémon ne correspond.</p>
    <section v-for="sec in sections" :key="sec.gen" class="sec">
      <div class="sec-head">
        <h2>Génération {{ sec.gen }} <span class="muted">· {{ sec.region }}</span></h2>
        <span class="muted small">{{ sec.owned }} / {{ sec.total }}</span>
      </div>
      <div class="grid-cards">
        <EntryTile v-for="e in sec.list" :key="e.id" :entry="e" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 4px;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.row h1 {
  margin: 0;
}
.sub {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: -6px;
  font-size: 0.85rem;
  color: var(--muted);
}
.sub b {
  color: var(--text);
}
.sub .val b {
  color: var(--gold-text);
}
.tools {
  display: flex;
  gap: 8px;
}
.tools .search {
  flex: 1;
}
.sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.sec-head h2 {
  margin: 22px 0 12px;
}
.sec-head h2 .muted {
  font-weight: 600;
  font-size: 0.9rem;
}
</style>
