import { db } from './data'
import type { Entry } from './types'

/** Réglages du classeur (écran Mon classeur), gardés sur le téléphone. */
export const LAYOUTS = { 4: [2, 2], 9: [3, 3], 12: [3, 4], 16: [4, 4] } as const
export type Slots = keyof typeof LAYOUTS
export interface BinderSettings {
  slots: Slots
  forms: boolean
  onlyOwned: boolean
  /** Chaque génération commence sur une nouvelle page. */
  byGen: boolean
  skip: number
  page: number
}
export const BINDER_KEY = 'pokedex-tcg:binder'
export const DEFAULT_BINDER: BinderSettings = { slots: 16, forms: true, onlyOwned: false, byGen: false, skip: 0, page: 1 }

export function readBinder(): Partial<BinderSettings> {
  try {
    return JSON.parse(localStorage.getItem(BINDER_KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Cases du classeur, dans l'ordre du Pokédex. null = case laissée vide. */
export function buildSlots(s: BinderSettings, has: (e: Entry) => boolean): (Entry | null)[] {
  const per = Number(s.slots)
  const list = db.entries.filter((e) => (s.forms || e.form === 'base') && (!s.onlyOwned || has(e)))
  const out: (Entry | null)[] = Array<null>(Math.max(0, s.skip | 0)).fill(null)
  let gen = 0
  for (const e of list) {
    // Nouvelle génération : on complète la page en cours avec des cases vides.
    if (s.byGen && e.gen !== gen && gen) while (out.length % per) out.push(null)
    gen = e.gen
    out.push(e)
  }
  return out
}

/** Page et case d'une entrée dans le classeur, d'après les réglages enregistrés. */
export function binderSpot(entryId: string, has: (e: Entry) => boolean): { page: number; pos: number } | null {
  const s = { ...DEFAULT_BINDER, ...readBinder() }
  const i = buildSlots(s, has).findIndex((e) => e?.id === entryId)
  if (i < 0) return null
  const per = Number(s.slots)
  return { page: Math.floor(i / per) + 1, pos: (i % per) + 1 }
}
