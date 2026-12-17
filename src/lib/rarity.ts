import { ref, watch } from 'vue'
import { db } from './data'
import type { Owned } from './types'

/**
 * Raretés TCGdex regroupées en niveaux, du plus courant au plus recherché.
 * (Chez TCGdex, « Magnifique rare » = les cartes secrètes arc-en-ciel / or de SL et EB.)
 */
export const TIERS = [
  { tier: 0, label: 'Commune', short: 'Commune et +' },
  { tier: 1, label: 'Rare', short: 'Rare et +' },
  { tier: 2, label: 'Holo', short: 'Holo et +' },
  { tier: 3, label: 'ex / V / GX', short: 'ex / V / GX et +' },
  { tier: 4, label: 'AR / TG / Full Art', short: 'AR / TG / Full Art et +' },
  { tier: 5, label: 'SAR / Alt / Secrète', short: 'SAR / Alt / Secrète et +' },
  { tier: 6, label: 'Gold', short: 'Gold' },
] as const

const INFO: Record<string, { tier: number; tag: string }> = {
  Commune: { tier: 0, tag: 'C' },
  'Peu Commune': { tier: 0, tag: 'PC' },
  'Sans Rareté': { tier: 0, tag: '' },
  Promo: { tier: 0, tag: 'Promo' },
  Rare: { tier: 1, tag: 'R' },
  'Pikachu Rare': { tier: 1, tag: 'R' },
  'Rare Holo': { tier: 2, tag: 'Holo' },
  'Holo Rare': { tier: 2, tag: 'Holo' },
  'Rare Holo LV.X': { tier: 2, tag: 'LV.X' },
  'Rare Prime': { tier: 2, tag: 'Prime' },
  'LÉGENDE': { tier: 2, tag: 'Légende' },
  'Rare Noir Blanc': { tier: 2, tag: 'Holo' },
  'Radieux Rare': { tier: 2, tag: 'Radieux' },
  'Collection Classique': { tier: 2, tag: 'Classique' },
  'Futuristic Rare': { tier: 2, tag: 'Holo' },
  'RGB Rare': { tier: 2, tag: 'Holo' },
  'Double rare': { tier: 3, tag: 'ex' },
  'Holo Rare V': { tier: 3, tag: 'V' },
  'Holo Rare VMAX': { tier: 3, tag: 'VMAX' },
  'Holo Rare VSTAR': { tier: 3, tag: 'VSTAR' },
  Magnifique: { tier: 3, tag: 'Magnifique' },
  'Illustration rare': { tier: 4, tag: 'AR' },
  'Ultra Rare': { tier: 4, tag: 'Full Art' },
  'Shiny rare': { tier: 4, tag: 'Shiny' },
  'Shiny rare V': { tier: 4, tag: 'Shiny' },
  'Shiny rare VMAX': { tier: 4, tag: 'Shiny' },
  'Chromatique ultra rare': { tier: 4, tag: 'Shiny' },
  'Mega Attack Rare': { tier: 4, tag: 'MAR' },
  TG: { tier: 4, tag: 'TG' },
  GG: { tier: 4, tag: 'GG' },
  'Illustration spéciale rare': { tier: 5, tag: 'SAR' },
  'Magnifique rare': { tier: 5, tag: 'Secrète' },
  'Hyper rare': { tier: 6, tag: 'Gold' },
  'Méga Hyper Rare': { tier: 6, tag: 'Gold' },
}

/** Niveau d'une rareté (-1 = inconnue). */
export const tierOf = (rarity?: string | null) => (rarity ? (INFO[rarity]?.tier ?? 1) : -1)
/** Étiquette courte affichée sur la carte (AR, SAR, Gold…). */
export const rarityTag = (rarity?: string | null) => (rarity ? (INFO[rarity]?.tag ?? rarity) : '')

// ---------- Objectif de rareté (réglé dans Compte, gardé sur le téléphone) ----------
const KEY = 'pokedex-tcg:goal'
const readGoal = () => {
  try {
    const v = Number(localStorage.getItem(KEY))
    return Number.isInteger(v) && v >= 0 && v <= 6 && localStorage.getItem(KEY) !== null ? v : 4
  } catch {
    return 4
  }
}
/** Rareté minimale visée pour chaque case du Pokédex (par défaut : AR / TG / Full Art). */
export const goal = ref<number>(readGoal())
watch(goal, (v) => {
  try {
    localStorage.setItem(KEY, String(v))
  } catch {}
})

let rarityById: Map<string, string> | null = null
/** Rareté d'une carte de l'index, par son id. */
export function rarityOfId(id: string | null | undefined): string | null {
  if (!id) return null
  if (!rarityById) {
    rarityById = new Map()
    for (const list of Object.values(db.raw)) for (const c of list) if (c[4]) rarityById.set(c[0], c[4])
  }
  return rarityById.get(id) ?? null
}

/**
 * Rareté notée dans ton Excel (« AR/TG », « Holographique », « GX »…), gardée dans la note à l'import.
 * Sert pour les cartes pas encore identifiées, qui n'ont pas de rareté TCGdex.
 */
export function noteTier(text: string | null | undefined): number {
  const t = (text ?? '').toLowerCase()
  if (!t) return -1
  if (/gold|hyper/.test(t)) return 6
  if (/\b(alt|sar|secr[eè]te?)\b/.test(t)) return 5
  if (/\b(ar|tg|gg|fa|full ?art|half ?art|shiny)\b|illustration/.test(t)) return 4
  if (/\b(ex|gx|v|vmax|vstar|v-?union|escouade|turbo|break)\b/.test(t)) return 3
  if (/holo/.test(t)) return 2
  if (/\b(rare)\b/.test(t)) return 1
  return -1
}

/** Meilleur niveau de rareté parmi des cartes possédées (-1 si inconnu). */
export const bestTier = (rows: Owned[]) =>
  rows.reduce((m, r) => Math.max(m, r.card_id ? tierOf(rarityOfId(r.card_id)) : noteTier(`${r.raw_ref ?? ''} ${r.note ?? ''}`)), -1)
