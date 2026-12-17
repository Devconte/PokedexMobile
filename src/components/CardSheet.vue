<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import CardImage from './CardImage.vue'
import { cardLabel, fetchPrice, type Price } from '../lib/data'
import { CONDITIONS, valueOf } from '../lib/prices'
import { goal, rarityTag, tierOf } from '../lib/rarity'
import type { Card, NewOwned, Owned } from '../lib/types'

const props = defineProps<{ card: Card; owned: Owned | null }>()
const emit = defineEmits<{ close: []; add: []; remove: []; feature: []; patch: [Partial<NewOwned>] }>()
const info = computed(() => cardLabel(props.card))
const note = ref(props.owned?.note ?? '')
const myPrice = ref(props.owned?.my_price != null ? String(props.owned.my_price) : '')
watch(
  () => props.owned,
  (o) => {
    note.value = o?.note ?? ''
    myPrice.value = o?.my_price != null ? String(o.my_price) : ''
  },
)
function saveMyPrice() {
  const v = myPrice.value.trim().replace(',', '.')
  const n = v === '' ? null : Number(v)
  if (n !== null && (!Number.isFinite(n) || n < 0)) return
  if (n !== (props.owned?.my_price ?? null)) emit('patch', { my_price: n })
}
const estimate = computed(() => (props.owned ? valueOf(props.owned, price.value) : null))

const price = ref<Price | null>(null)
const priceLoading = ref(true)
watch(
  () => props.card.id,
  async () => {
    price.value = null
    priceLoading.value = true
    price.value = await fetchPrice(props.card)
    priceLoading.value = false
  },
  { immediate: true },
)
const eur = (v: number | null) => (v == null ? '—' : v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }))
const searchUrl = computed(
  () => `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(props.card.name)}`,
)
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div class="sheet" role="dialog" :aria-label="card.name">
      <div class="big card-ratio"><CardImage :src="card.img" :fallback="card.fallback" :card-id="card.id" quality="high" :alt="card.name" /></div>
      <div class="body">
        <h2>{{ card.name }}</h2>
        <p class="muted small">{{ info.set }} · {{ info.num }}<template v-if="info.year"> · {{ info.year }}</template></p>
        <p v-if="card.rarity" class="rar">
          <span class="rpill" :class="{ goal: tierOf(card.rarity) >= goal }">{{ rarityTag(card.rarity) || card.rarity }}</span>
          <span class="muted small">{{ card.rarity }}<template v-if="tierOf(card.rarity) >= goal"> · ★ rareté visée</template></span>
        </p>

        <div class="price">
          <template v-if="priceLoading"><span class="muted small">Prix Cardmarket…</span></template>
          <template v-else-if="price && (price.trend || price.low)">
            <div class="pcell"><span class="muted small">Tendance</span><b>{{ eur(price.trend) }}</b></div>
            <div class="pcell"><span class="muted small">À partir de</span><b>{{ eur(price.low) }}</b></div>
            <div class="pcell"><span class="muted small">Moy. 30 j</span><b>{{ eur(price.avg30) }}</b></div>
            <div v-if="price.holoTrend" class="pcell"><span class="muted small">Reverse</span><b>{{ eur(price.holoTrend) }}</b></div>
          </template>
          <span v-else class="muted small">Pas de prix connu pour cette carte.</span>
        </div>
        <p v-if="price && (price.trend || price.low)" class="muted small pnote">Prix Cardmarket toutes langues confondues.</p>
        <a class="btn block" :href="price?.url ?? searchUrl" target="_blank" rel="noopener">Voir les offres en français sur Cardmarket ↗</a>

        <template v-if="owned">
          <p class="ok">✓ Dans ta collection<template v-if="owned.featured"> · ★ affichée dans le Pokédex</template></p>
          <div class="fields">
            <label class="field">
              <span class="muted small">État</span>
              <select class="input" :value="owned.condition ?? ''" @change="emit('patch', { condition: ($event.target as HTMLSelectElement).value || null })">
                <option value="">Non renseigné</option>
                <option v-for="c in CONDITIONS" :key="c.code" :value="c.code">{{ c.label }} ({{ c.code }})</option>
              </select>
            </label>
            <label class="field">
              <span class="muted small">Ma cote (€)</span>
              <input v-model="myPrice" class="input" inputmode="decimal" placeholder="optionnel" @change="saveMyPrice" />
            </label>
          </div>
          <p v-if="estimate?.value != null" class="muted small">
            Valeur retenue : <b>{{ eur(estimate.value) }}</b>
            {{ estimate.manual ? '(ta cote)' : owned.condition ? '(estimation selon l’état)' : '(tendance Cardmarket)' }}
          </p>
          <textarea v-model="note" class="input" rows="2" placeholder="Note (reverse, gradée…)" @change="emit('patch', { note: note || null })" />
          <div class="actions">
            <button v-if="!owned.featured" class="btn primary" @click="emit('feature')">★ Afficher dans le Pokédex</button>
            <button class="btn danger" @click="emit('remove')">Retirer</button>
          </div>
        </template>
        <div v-else class="actions">
          <button class="btn primary block" @click="emit('add')">+ Je l'ai</button>
        </div>
        <button class="btn block" @click="emit('close')">Fermer</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: #000b;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.sheet {
  width: 100%;
  max-width: 520px;
  max-height: 94dvh;
  overflow-y: auto;
  background: var(--surface);
  border-radius: 18px 18px 0 0;
  padding: 16px 16px calc(16px + var(--safe-b));
}
@media (min-width: 700px) {
  .backdrop {
    align-items: center;
  }
  .sheet {
    border-radius: 18px;
  }
}
.big {
  width: min(72%, 300px);
  margin: 0 auto;
  border-radius: 12px;
}
.body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.body h2 {
  margin: 12px 0 0;
}
.body p {
  margin: 0;
}
.price {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
  gap: 8px;
  background: var(--surface-2);
  border-radius: 10px;
  padding: 10px 12px;
}
.body .pnote {
  margin-top: -4px;
  font-size: 0.72rem;
}
.pcell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: -4px !important;
}
.rpill {
  padding: 2px 9px;
  border-radius: 99px;
  background: var(--surface-2);
  font-size: 0.75rem;
  font-weight: 700;
}
.rpill.goal {
  background: var(--gold);
  color: #1a1400;
}
.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ok {
  color: var(--ok);
  font-weight: 600;
}
.actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.actions .btn {
  flex: 1;
}
</style>
