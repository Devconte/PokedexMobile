import type { Card, Entry, SetInfo } from './types'
import { cardFitsForm, filterForEntry } from './forms'

const ASSETS = 'https://assets.tcgdex.net'
const API = 'https://api.tcgdex.net/v2/fr'

type RawCard = [id: string, localId: string, name: string, hasImage: 0 | 1, rarity?: string]

export const db = {
  entries: [] as Entry[],
  byId: new Map<string, Entry>(),
  byDex: new Map<number, Entry[]>(),
  sets: {} as Record<string, SetInfo>,
  raw: {} as Record<string, RawCard[]>,
  meta: { updated: '', cards: 0 },
}

let loading: Promise<void> | null = null
export function loadData() {
  loading ??= (async () => {
    const get = (n: string) => fetch(`${import.meta.env.BASE_URL}data/${n}.json`).then((r) => r.json())
    const [entries, sets, raw, meta] = await Promise.all([get('pokedex'), get('sets'), get('cards'), get('meta')])
    db.entries = entries
    db.sets = sets
    db.raw = raw
    db.meta = meta
    for (const e of db.entries) {
      db.byId.set(e.id, e)
      if (!db.byDex.has(e.dex)) db.byDex.set(e.dex, [])
      db.byDex.get(e.dex)!.push(e)
    }
  })()
  return loading
}

export const setIdOf = (cardId: string, localId?: string) =>
  localId ? cardId.slice(0, cardId.length - localId.length - 1) : cardId.slice(0, cardId.lastIndexOf('-'))

/**
 * Collection Classique 30ᵉ Anniversaire : TCGdex n'a pas d'image pour ces rééditions.
 * On affiche l'image de la carte d'origine (même illustration).
 */
const REPRINTS: Record<string, string> = {
  '30th-c-001': 'base1-4', '30th-c-002': 'ex1-5', '30th-c-003': 'ex11-113', '30th-c-004': 'bw10-11',
  '30th-c-005': 'gym1-18', '30th-c-006': 'ex7-19', '30th-c-007': 'neo1-25', '30th-c-008': 'sm9-33',
  '30th-c-009': 'xy9-41', '30th-c-010': 'dp6-43', '30th-c-011': 'pl1-47', '30th-c-012': 'swsh4-50',
  '30th-c-013': 'sm4-57', '30th-c-014': 'base1-58', '30th-c-015': 'gym2-69', '30th-c-016': 'bw6-85',
  '30th-c-017': 'sm1-89', '30th-c-018': 'hgss4-94', '30th-c-019': 'hgss4-99', '30th-c-020': 'hgss4-100',
  '30th-c-021': 'bw3-92', '30th-c-022': 'dp4-106', '30th-c-023': 'xy5-106', '30th-c-024': 'neo4-106',
  '30th-c-025': 'ex10-108', '30th-c-026': 'swsh8-114', '30th-c-027': 'swsh9-123', '30th-c-028': 'swsh1-138',
  '30th-c-029': 'ecard2-149', '30th-c-030': 'sv02-203',
}

const OLD_SERIES: Record<string, string> = { gym1: 'gym', gym2: 'gym', ex7: 'ex' }

let frImages: Set<string> | null = null
/** Ids des cartes qui ont une image en français chez TCGdex. */
function hasFrImage(id: string) {
  if (!frImages) {
    frImages = new Set()
    for (const list of Object.values(db.raw)) for (const c of list) if (c[3]) frImages.add(c[0])
  }
  return frImages.has(id)
}

function toCard(raw: RawCard): Card {
  const card = baseCard(raw)
  const src = REPRINTS[raw[0]]
  if (src) {
    const setId = setIdOf(src)
    // Quelques extensions anciennes n'existent pas en français : leur série est donnée à la main.
    const serie = db.sets[setId]?.serie ?? OLD_SERIES[setId]
    const path = serie ? `${serie}/${setId}/${src.slice(setId.length + 1)}` : null
    const fr = hasFrImage(src)
    return {
      ...card,
      img: path ? `${ASSETS}/${fr ? 'fr' : 'en'}/${path}` : null,
      fallback: path && fr ? `${ASSETS}/en/${path}` : null,
    }
  }
  return card
}

function baseCard([id, localId, name, hasImage, rarity]: RawCard): Card {
  const setId = setIdOf(id, localId)
  const serie = db.sets[setId]?.serie
  const path = serie ? `${serie}/${setId}/${localId}` : null
  return {
    id,
    localId,
    name,
    setId,
    img: path ? `${ASSETS}/${hasImage ? 'fr' : 'en'}/${path}` : null,
    fallback: path && hasImage ? `${ASSETS}/en/${path}` : null,
    rarity: rarity ?? null,
  }
}

const byDate = (a: Card, b: Card) =>
  (db.sets[b.setId]?.date ?? '').localeCompare(db.sets[a.setId]?.date ?? '') ||
  a.localId.localeCompare(b.localId, undefined, { numeric: true })

const dexCache = new Map<number, Card[]>()
/** Toutes les cartes FR d'un numéro Pokédex, de la plus récente à la plus ancienne. */
export function cardsForDex(dex: number): Card[] {
  if (!dexCache.has(dex)) dexCache.set(dex, (db.raw[dex] ?? []).map(toCard).sort(byDate))
  return dexCache.get(dex)!
}

export function cardsForEntry(entry: Entry, all = false, extra: Card[] = []): Card[] {
  const cards = [...extra, ...cardsForDex(entry.dex)]
  return all ? cards : filterForEntry(cards, entry, db.byDex.get(entry.dex) ?? [])
}

/** Case du Pokédex où ranger une carte : sa forme (Méga, Alola…) si elle a sa case, sinon le Pokémon de base. */
export function entryForCard(card: Pick<Card, 'name'>, dex: number): Entry | undefined {
  const list = db.byDex.get(dex) ?? []
  return list.find((e) => e.form !== 'base' && cardFitsForm(card.name, e.form, e.variant)) ?? list.find((e) => e.form === 'base') ?? list[0]
}

/** Génération d'un numéro Pokédex. */
export const genOf = (dex: number) => db.byDex.get(dex)?.[0]?.gen ?? 0

/** Nom affiché pour un numéro Pokédex (le Pokémon de base). */
export const speciesName = (dex: number) => {
  const list = db.byDex.get(dex) ?? []
  const e = list.find((x) => x.form === 'base') ?? list[0]
  return e ? (e.species ?? e.name) : `#${dex}`
}

const POCKET =/^(A\d|B\d|P-)/
/** Cartes sorties après la génération de l'index (interrogation en direct de l'API). */
export async function fetchNewCards(dex: number): Promise<Card[]> {
  try {
    const r = await fetch(`${API}/cards?dexId=eq:${dex}`)
    if (!r.ok) return []
    const list: { id: string; localId: string; name: string; image?: string }[] = await r.json()
    const known = new Set((db.raw[dex] ?? []).map((c) => c[0]))
    return list
      .filter((c) => !known.has(c.id))
      .filter((c) => !POCKET.test(setIdOf(c.id, c.localId)))
      .map((c) => ({ ...toCard([c.id, c.localId, c.name, c.image ? 1 : 0]), img: c.image ?? null, fallback: null }))
  } catch {
    return []
  }
}

/**
 * Image de secours sur pokemontcg.io (gratuit), pour les cartes sans image chez TCGdex (ex. Galeries de Dresseurs).
 * Les ids d'extension diffèrent un peu : "sm7.5" -> "sm75", "swsh12.5gg" -> "swsh12pt5gg", "sv3.5" -> "sv3pt5".
 */
export function ptcgImage(cardId: string, quality: 'low' | 'high' = 'low'): string | null {
  cardId = REPRINTS[cardId] ?? cardId
  const i = cardId.lastIndexOf('-')
  if (i < 1) return null
  const set = cardId.slice(0, i).replace(/\.5/, (_m, _at, s: string) => (/^(swsh12|sv)/.test(s) ? 'pt5' : '5'))
  const num = cardId.slice(i + 1).replace(/^0+(?=\d)/, '')
  return `https://images.pokemontcg.io/${set}/${num}${quality === 'high' ? '_hires' : ''}.png`
}

export interface Price {
  trend: number | null
  low: number | null
  avg30: number | null
  /** Prix de la version reverse / holo quand Cardmarket les distingue. */
  holoTrend: number | null
  url: string
}

const priceCache = new Map<string, Promise<Price | null>>()
/** Prix Cardmarket (fournis gratuitement par TCGdex, mis à jour chaque jour). */
export function fetchPrice(card: Pick<Card, 'id' | 'name'>, force = false): Promise<Price | null> {
  if (force || !priceCache.has(card.id)) {
    priceCache.set(
      card.id,
      (async () => {
        try {
          const r = await fetch(`${API}/cards/${encodeURIComponent(card.id)}`)
          if (!r.ok) return null
          const cm = (await r.json()).pricing?.cardmarket
          const num = (v: unknown) => (typeof v === 'number' && v > 0 ? v : null)
          return {
            trend: num(cm?.trend),
            low: num(cm?.low),
            avg30: num(cm?.avg30),
            holoTrend: num(cm?.['trend-holo']),
            url: cm?.idProduct
              ? // language=2 : n'affiche que les offres de cartes en français.
                `https://www.cardmarket.com/fr/Pokemon/Products?idProduct=${cm.idProduct}&language=2`
              : `https://www.cardmarket.com/fr/Pokemon/Products/Search?searchString=${encodeURIComponent(card.name)}`,
          }
        } catch {
          return null
        }
      })(),
    )
  }
  return priceCache.get(card.id)!
}

export function cardLabel(c: Pick<Card, 'setId' | 'localId'>) {
  const s = db.sets[c.setId]
  const numeric = /^\d+$/.test(c.localId)
  const num = s?.official && numeric ? `${c.localId}/${String(s.official).padStart(c.localId.length, '0')}` : c.localId
  return { set: s?.name ?? c.setId, num, year: s?.date?.slice(0, 4) ?? '' }
}
