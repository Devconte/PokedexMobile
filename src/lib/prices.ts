import { fetchPrice, type Price } from './data'
import type { Owned } from './types'

/** États Cardmarket, du meilleur au pire, avec une décote indicative par rapport au prix « tendance ». */
export const CONDITIONS = [
  { code: 'MT', label: 'Mint', factor: 1 },
  { code: 'NM', label: 'Near Mint', factor: 1 },
  { code: 'EX', label: 'Excellent', factor: 0.85 },
  { code: 'GD', label: 'Good', factor: 0.7 },
  { code: 'LP', label: 'Light Played', factor: 0.6 },
  { code: 'PL', label: 'Played', factor: 0.45 },
  { code: 'PO', label: 'Poor', factor: 0.3 },
] as const

export const conditionOf = (code?: string | null) => CONDITIONS.find((c) => c.code === code)

/** Prix de référence d'une carte : tendance Cardmarket, sinon moyenne 30 j, sinon le moins cher. */
export const basePrice = (p: Price | null) => p?.trend ?? p?.avg30 ?? p?.low ?? null

/** Valeur d'une carte possédée : ta cote si tu l'as notée, sinon la tendance ajustée à l'état. */
export function valueOf(row: Owned, p: Price | null): { value: number | null; manual: boolean } {
  if (row.my_price != null) return { value: row.my_price, manual: true }
  const base = basePrice(p)
  return { value: base == null ? null : base * (conditionOf(row.condition)?.factor ?? 1), manual: false }
}

// Cache des prix sur le téléphone (24 h) : évite de tout recharger à chaque visite des statistiques.
const LS_KEY = 'pokedex-tcg:prices'
const TTL = 24 * 3600e3
type Stored = Record<string, { p: Price | null; t: number }>
const readStore = (): Stored => {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}')
  } catch {
    return {}
  }
}
const store = readStore()
let saveTimer: ReturnType<typeof setTimeout> | undefined
const save = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(store))
    } catch {}
  }, 500)
}

export const cachedPrice = (id: string) => store[id]?.p ?? null
export const pricesUpdatedAt = (ids: string[]) => {
  const ts = ids.map((id) => store[id]?.t).filter((t): t is number => !!t)
  return ts.length ? new Date(Math.min(...ts)) : null
}

/** Charge les prix des cartes demandées (6 à la fois), en réutilisant le cache s'il est frais. */
export async function loadPrices(
  cards: { id: string; name: string }[],
  force = false,
  onProgress?: (done: number, total: number) => void,
) {
  const todo = cards.filter((c) => force || !store[c.id] || Date.now() - store[c.id].t > TTL)
  let done = 0
  onProgress?.(0, todo.length)
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(
      todo.slice(i, i + 6).map(async (c) => {
        const p = await fetchPrice(c, force)
        // Une erreur réseau (null) n'écrase pas un prix déjà connu.
        if (p || !store[c.id]) store[c.id] = { p, t: Date.now() }
        onProgress?.(++done, todo.length)
      }),
    )
    save()
  }
}
