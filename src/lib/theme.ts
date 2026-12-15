import { ref, watch } from 'vue'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'pokedex-tcg:theme'

const read = (): Theme => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

/** Thème choisi dans Compte. "auto" suit le réglage du téléphone. */
export const theme = ref<Theme>(read())

function apply(t: Theme) {
  const root = document.documentElement
  if (t === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', t)
  // Couleur de la barre d'état du téléphone
  const dark = t === 'dark' || (t === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1115' : '#f3f4f7')
}

watch(
  theme,
  (t) => {
    apply(t)
    try {
      localStorage.setItem(KEY, t)
    } catch {}
  },
  { immediate: true },
)
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => apply(theme.value))
