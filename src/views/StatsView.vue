<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import CardImage from '../components/CardImage.vue'
import { db, setIdOf } from '../lib/data'
import { cachedPrice, loadPrices, pricesUpdatedAt, valueOf } from '../lib/prices'
import { goal, TIERS } from '../lib/rarity'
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
/** Objectif de rareté : cases dont la meilleure carte atteint la rareté visée. */
const target = computed(() => {
  const reached = db.entries.filter((e) => (col.best.get(e.id) ?? -1) >= goal.value).length
  const upgrade = db.entries.filter((e) => col.display.get(e.id)?.kind === 'card' && (col.best.get(e.id) ?? -1) < goal.value).length
  return { reached, upgrade, total: db.entries.length, pct: pct(reached, db.entries.length), label: TIERS[goal.value].label }
})
const GEN_COLORS = ['#ef3b2d', '#e0a91b', '#3b82f6', '#2fbf71', '#a855f7', '#ec4899', '#f97316', '#14b8a6', '#6366f1']
const genColor = (g: number) => GEN_COLORS[(g - 1) % GEN_COLORS.length]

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

    <section v-if="owned.length" class="worth">
      <div class="wrow">
        <div class="wmain">
          <span class="eyebrow wlabel">Valeur de ma collection</span>
          <b class="big">{{ eur(worth.total) }}</b>
          <span class="muted small">
            {{ worth.priced }} carte{{ worth.priced > 1 ? 's' : '' }}
            <template v-if="worth.manual"> · dont {{ worth.manual }} à ta cote</template>
            <template v-if="worth.missing"> · {{ worth.missing }} sans prix</template>
          </span>
        </div>
        <button class="btn small" :disabled="!!progress" @click="refreshPrices(true)">Actualiser</button>
      </div>
      <div v-if="progress" class="load">
        <span class="muted small">Chargement des prix… {{ progress.done }} / {{ progress.total }}</span>
        <div class="bar gold-bar"><i :style="{ width: (progress.done / progress.total) * 100 + '%' }" /></div>
      </div>
      <p class="muted note">
        Tendance Cardmarket (toutes langues), ajustée selon l’état, ou ta cote si tu l’as notée.<template v-if="updatedAt"> Prix du {{ updatedAt }}.</template>
      </p>
    </section>

    <div class="kpis">
      <div class="card-panel kpi">
        <div class="ring" :style="{ '--p': total.pct, '--c': 'var(--accent)', '--size': '54px' }"><span>{{ Math.round(total.pct) }}%</span></div>
        <div class="ktext"><span class="muted small">Pokédex</span><b>{{ total.owned }} / {{ total.total }}</b></div>
      </div>
      <div class="card-panel kpi">
        <div class="ring" :style="{ '--p': species.pct, '--c': '#3b82f6', '--size': '54px' }"><span>{{ Math.round(species.pct) }}%</span></div>
        <div class="ktext"><span class="muted small">Espèces</span><b>{{ species.owned }} / {{ species.total }}</b></div>
      </div>
      <div class="card-panel kpi">
        <div class="kicon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6" /></svg>
        </div>
        <div class="ktext"><span class="muted small">Cartes</span><b>{{ cards }}</b></div>
      </div>
      <RouterLink :to="unknown.length ? '/?f=unknown' : '/stats'" class="card-panel kpi">
        <div class="kicon" :class="{ warn: unknown.length }">?</div>
        <div class="ktext"><span class="muted small">À identifier</span><b>{{ unknown.length || '✓' }}</b></div>
      </RouterLink>
    </div>

    <section class="card-panel goalbox">
      <div class="ring" :style="{ '--p': target.pct, '--c': 'var(--gold)', '--size': '62px' }"><span>{{ Math.round(target.pct) }}%</span></div>
      <div class="gtext">
        <span class="muted small">Objectif de rareté · <b class="gold">{{ target.label }}</b></span>
        <b class="gnum">{{ target.reached }} / {{ target.total }}</b>
        <span class="small">
          <RouterLink v-if="target.upgrade" to="/?f=upgrade" class="glink">{{ target.upgrade }} à upgrader →</RouterLink>
          <RouterLink to="/compte" class="muted"> · changer</RouterLink>
        </span>
      </div>
    </section>

    <template v-if="topCards.length">
      <div class="h-row">
        <h2>Mes cartes les plus chères</h2>
      </div>
      <div class="top">
        <RouterLink v-for="(v, i) in topCards" :key="v.row.id" :to="`/p/${v.row.entry_id}`" class="tc">
          <div class="card-ratio mine"><CardImage :src="v.row.image" :card-id="v.row.card_id" :alt="v.row.card_name ?? ''" /></div>
          <span class="rank">{{ i + 1 }}</span>
          <span class="tname">{{ v.row.card_name }}</span>
          <b class="tprice gold">{{ eur(v.value!) }}<span v-if="v.manual" title="Ta cote"> ✎</span></b>
        </RouterLink>
      </div>
    </template>

    <h2>Par génération</h2>
    <div class="card-panel rows">
      <div v-for="[g, st] in byGen" :key="g" class="r">
        <span class="lbl">Gén. {{ g }}</span>
        <div class="bar"><i :style="{ width: pct(st.owned, st.total) + '%', background: genColor(g) }" /></div>
        <span class="val">{{ st.owned }}/{{ st.total }}</span>
      </div>
    </div>

    <template v-if="worthByGen.length">
      <h2>Valeur par génération</h2>
      <div class="card-panel rows">
        <div v-for="[g, v] in worthByGen" :key="g" class="r">
          <span class="lbl">Gén. {{ g }}</span>
          <div class="bar"><i :style="{ width: (v / maxGenWorth) * 100 + '%', background: 'var(--gold)' }" /></div>
          <span class="val">{{ eur(v) }}</span>
        </div>
      </div>
    </template>

    <h2>Formes spéciales</h2>
    <div class="card-panel rows">
      <div v-for="[f, st] in byForm" :key="f" class="r">
        <span class="lbl">{{ FORM_LABEL[f] }}</span>
        <div class="bar"><i :style="{ width: pct(st.owned, st.total) + '%' }" /></div>
        <span class="val">{{ st.owned }}/{{ st.total }}</span>
      </div>
    </div>

    <template v-if="topSets.length">
      <h2>Extensions les plus présentes</h2>
      <div class="card-panel rows">
        <div v-for="x in topSets" :key="x.id" class="r">
          <span class="lbl set">{{ x.name }}</span>
          <div class="bar"><i :style="{ width: (x.n / maxSet) * 100 + '%', background: '#3b82f6' }" /></div>
          <span class="val">{{ x.n }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* Valeur */
.worth {
  margin-top: 14px;
  padding: 18px;
  border-radius: 20px;
  background: linear-gradient(150deg, var(--gold-soft), var(--surface) 70%);
  border: 1px solid color-mix(in srgb, var(--gold) 35%, var(--line));
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wrow {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.wmain {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.wlabel {
  color: var(--gold-text);
}
.big {
  font-family: var(--font-title);
  font-size: 2.5rem;
  font-weight: 800;
  line-height: 1.05;
  color: var(--gold-text);
  font-variant-numeric: tabular-nums;
}
.load {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.gold-bar > i {
  background: var(--gold);
}
.note {
  margin: 0;
  font-size: 0.72rem;
}

/* Objectif de rareté */
.goalbox {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 10px;
}
.gtext {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.gnum {
  font-family: var(--font-title);
  font-size: 1.4rem;
}
.glink {
  color: var(--accent);
  font-weight: 600;
}
/* Chiffres clés */
.kpis {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}
@media (min-width: 700px) {
  .kpis {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.kpi {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.ring > span {
  background: var(--surface);
  font-size: 0.82rem;
}
.ktext {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
  min-width: 0;
}
.ktext b {
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
}
.kicon {
  flex: none;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--surface-2);
  display: grid;
  place-items: center;
  font-family: var(--font-title);
  font-weight: 800;
  font-size: 1.2rem;
  color: var(--muted);
}
.kicon.warn {
  background: var(--warn);
  color: #000;
}

/* Top des cartes : carrousel */
.top {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  scrollbar-width: none;
  margin: 0 -16px;
  padding: 4px 16px 8px;
  scroll-snap-type: x mandatory;
}
.top::-webkit-scrollbar {
  display: none;
}
.tc {
  position: relative;
  flex: none;
  width: 104px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  scroll-snap-align: start;
}
.rank {
  position: absolute;
  top: 5px;
  left: 5px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 99px;
  background: #000000c0;
  color: #fff;
  font-size: 0.72rem;
  font-weight: 800;
  display: grid;
  place-items: center;
}
.tname {
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tprice {
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

/* Barres */
.rows {
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.r {
  display: grid;
  grid-template-columns: minmax(64px, 120px) minmax(0, 1fr) 76px;
  align-items: center;
  gap: 10px;
  font-size: 0.85rem;
}
.lbl {
  font-weight: 600;
}
.lbl.set {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: 500;
}
.val {
  text-align: right;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
</style>
