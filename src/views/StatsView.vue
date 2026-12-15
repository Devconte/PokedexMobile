<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import CardImage from '../components/CardImage.vue'
import { db, setIdOf } from '../lib/data'
import { cachedPrice, loadPrices, pricesUpdatedAt, valueOf } from '../lib/prices'
import { FORM_LABEL } from '../lib/forms'
import type { Entry, Form } from '../lib/types'
import { useCollection } from '../stores/collection'

const col = useCollection()

const has = (e: Entry) => col.display.has(e.id)
function group<K>(key: (e: Entry) => K) {
  const m = new Map<K, { total: number; owned: number }>()
  for (const e of db.entries) {
    const k = key(e)
    if (!m.has(k)) m.set(k, { total: 0, owned: 0 })
    const g = m.get(k)!
    g.total++
    if (has(e)) g.owned++
  }
  return m
}
const pct = (o: number, t: number) => (t ? Math.round((o / t) * 1000) / 10 : 0)

const total = computed(() => {
  const owned = db.entries.filter(has).length
  return { owned, total: db.entries.length, pct: pct(owned, db.entries.length) }
})
const species = computed(() => {
  const all = new Set(db.entries.map((e) => e.dex))
  const owned = new Set(db.entries.filter(has).map((e) => e.dex))
  return { owned: owned.size, total: all.size, pct: pct(owned.size, all.size) }
})
const byGen = computed(() => [...group((e) => e.gen)].sort((a, b) => a[0] - b[0]))
const byForm = computed(() => [...group((e) => e.form)].filter(([f]) => f !== 'base') as [Form, { total: number; owned: number }][])

const cards = computed(() => col.rows.filter((r) => r.card_id).length)
const unknown = computed(() => col.rows.filter((r) => !r.card_id))

const topSets = computed(() => {
  const m = new Map<string, number>()
  for (const r of col.rows) if (r.card_id) m.set(setIdOf(r.card_id), (m.get(setIdOf(r.card_id)) ?? 0) + 1)
  return [...m]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([id, n]) => ({ id, n, name: db.sets[id]?.name ?? id, logo: db.sets[id]?.logo }))
})
const maxSet = computed(() => topSets.value[0]?.n ?? 1)

// ---------- Valeur de la collection ----------
const owned = computed(() => col.rows.filter((r) => r.card_id))
const progress = ref<{ done: number; total: number } | null>(null)
const tick = ref(0) // force le recalcul quand des prix arrivent
async function refreshPrices(force = false) {
  if (progress.value) return
  const cards = owned.value.map((r) => ({ id: r.card_id!, name: r.card_name ?? '' }))
  await loadPrices(cards, force, (done, total) => {
    progress.value = total ? { done, total } : null
    if (done % 12 === 0) tick.value++
  })
  progress.value = null
  tick.value++
}
onMounted(() => refreshPrices())

const eur = (v: number) => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: v >= 100 ? 0 : 2 })
const entryById = new Map(db.entries.map((e) => [e.id, e]))

const valued = computed(() => {
  void tick.value
  return owned.value.map((r) => ({ row: r, ...valueOf(r, cachedPrice(r.card_id!)) }))
})
const worth = computed(() => {
  let total = 0, priced = 0, manual = 0
  for (const v of valued.value) {
    if (v.value == null) continue
    total += v.value
    priced++
    if (v.manual) manual++
  }
  return { total, priced, manual, missing: valued.value.length - priced }
})
const topCards = computed(() =>
  valued.value
    .filter((v) => v.value != null)
    .sort((a, b) => b.value! - a.value!)
    .slice(0, 10),
)
const worthByGen = computed(() => {
  const m = new Map<number, number>()
  for (const v of valued.value) {
    const g = entryById.get(v.row.entry_id)?.gen
    if (g && v.value != null) m.set(g, (m.get(g) ?? 0) + v.value)
  }
  return [...m].sort((a, b) => a[0] - b[0])
})
const maxGenWorth = computed(() => Math.max(1, ...worthByGen.value.map(([, v]) => v)))
const updatedAt = computed(() => {
  void tick.value
  const d = pricesUpdatedAt(owned.value.map((r) => r.card_id!))
  return d ? d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null
})
</script>

<template>
  <div class="page">
    <h1>Statistiques</h1>

    <div class="kpis">
      <div class="card-panel kpi">
        <span class="muted small">Pokédex</span>
        <b>{{ total.pct }}%</b>
        <span class="small">{{ total.owned }} / {{ total.total }} cases</span>
      </div>
      <div class="card-panel kpi">
        <span class="muted small">Espèces</span>
        <b>{{ species.pct }}%</b>
        <span class="small">{{ species.owned }} / {{ species.total }}</span>
      </div>
      <div class="card-panel kpi">
        <span class="muted small">Cartes</span>
        <b>{{ cards }}</b>
        <span class="small">identifiées</span>
      </div>
      <div class="card-panel kpi">
        <span class="muted small">À identifier</span>
        <b :class="{ warn: unknown.length }">{{ unknown.length }}</b>
        <RouterLink v-if="unknown.length" to="/?f=unknown" class="small link">voir</RouterLink>
        <span v-else class="small">✓</span>
      </div>
    </div>

    <template v-if="owned.length">
      <h2>Valeur de ma collection</h2>
      <div class="card-panel worth">
        <div class="wrow">
          <div>
            <b class="big">{{ eur(worth.total) }}</b>
            <p class="muted small">
              {{ worth.priced }} carte{{ worth.priced > 1 ? 's' : '' }} estimée{{ worth.priced > 1 ? 's' : '' }}
              <template v-if="worth.manual"> · dont {{ worth.manual }} à ta cote</template>
              <template v-if="worth.missing"> · {{ worth.missing }} sans prix</template>
            </p>
          </div>
          <button class="btn small" :disabled="!!progress" @click="refreshPrices(true)">Actualiser</button>
        </div>
        <div v-if="progress" class="load">
          <span class="muted small">Chargement des prix… {{ progress.done }} / {{ progress.total }}</span>
          <div class="bar"><i :style="{ width: (progress.done / progress.total) * 100 + '%' }" /></div>
        </div>
        <p class="muted small note">
          Tendance Cardmarket (toutes langues), ajustée selon l’état renseigné, ou ta cote si tu l’as notée.
          <template v-if="updatedAt"> Prix du {{ updatedAt }}.</template>
        </p>
      </div>

      <template v-if="topCards.length">
        <h3>Mes cartes les plus chères</h3>
        <div class="top">
          <RouterLink v-for="(v, i) in topCards" :key="v.row.id" :to="`/p/${v.row.entry_id}`" class="tc">
            <div class="card-ratio"><CardImage :src="v.row.image" :card-id="v.row.card_id" :alt="v.row.card_name ?? ''" /></div>
            <span class="rank">{{ i + 1 }}</span>
            <span class="tname">{{ v.row.card_name }}</span>
            <b class="tprice">{{ eur(v.value!) }}<span v-if="v.manual" title="Ta cote"> ✎</span></b>
          </RouterLink>
        </div>
      </template>

      <template v-if="worthByGen.length">
        <h3>Valeur par génération</h3>
        <div class="card-panel rows">
          <div v-for="[g, v] in worthByGen" :key="g" class="r">
            <span class="lbl">Gén. {{ g }}</span>
            <div class="bar"><i :style="{ width: (v / maxGenWorth) * 100 + '%' }" /></div>
            <span class="val">{{ eur(v) }}</span>
          </div>
        </div>
      </template>
    </template>

    <h2>Par génération</h2>
    <div class="card-panel rows">
      <div v-for="[g, s] in byGen" :key="g" class="r">
        <span class="lbl">Gén. {{ g }}</span>
        <div class="bar"><i :style="{ width: pct(s.owned, s.total) + '%' }" /></div>
        <span class="val">{{ s.owned }}/{{ s.total }}</span>
      </div>
    </div>

    <h2>Formes spéciales</h2>
    <div class="card-panel rows">
      <div v-for="[f, s] in byForm" :key="f" class="r">
        <span class="lbl">{{ FORM_LABEL[f] }}</span>
        <div class="bar"><i :style="{ width: pct(s.owned, s.total) + '%' }" /></div>
        <span class="val">{{ s.owned }}/{{ s.total }}</span>
      </div>
    </div>

    <template v-if="topSets.length">
      <h2>Extensions les plus présentes</h2>
      <div class="card-panel rows">
        <div v-for="s in topSets" :key="s.id" class="r">
          <span class="lbl set">{{ s.name }}</span>
          <div class="bar"><i :style="{ width: (s.n / maxSet) * 100 + '%' }" /></div>
          <span class="val">{{ s.n }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.kpis {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
  margin-top: 12px;
}
@media (min-width: 700px) {
  .kpis {
    grid-template-columns: repeat(4, 1fr);
  }
}
.kpi {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.kpi b {
  font-size: 1.6rem;
  font-variant-numeric: tabular-nums;
}
.warn {
  color: var(--warn);
}
.link {
  color: var(--accent);
  font-weight: 600;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.r {
  display: grid;
  grid-template-columns: minmax(80px, 140px) 1fr 76px;
  align-items: center;
  gap: 10px;
  font-size: 0.85rem;
}
.lbl.set {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.worth {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.wrow {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.wrow p {
  margin: 2px 0 0;
}
.big {
  font-size: 1.9rem;
  font-variant-numeric: tabular-nums;
}
.load {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.note {
  margin: 0;
  font-size: 0.72rem;
}
.top {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 10px;
}
.tc {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.rank {
  position: absolute;
  top: 4px;
  left: 4px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 99px;
  background: #000b;
  color: #fff;
  font-size: 0.7rem;
  font-weight: 800;
  display: grid;
  place-items: center;
}
.tname {
  font-size: 0.75rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tprice {
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
}
.val {
  text-align: right;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
</style>
