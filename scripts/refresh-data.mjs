// Lancé par Vercel avant chaque build : regénère l'index des cartes depuis TCGdex
// (nouvelles extensions, nouvelles images). Si TCGdex répond mal, on garde l'index du dépôt :
// le déploiement ne doit jamais échouer ni publier un index tronqué à cause de ça.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const files = ['pokedex', 'sets', 'cards', 'meta'].map((n) => new URL(`../public/data/${n}.json`, import.meta.url))
const backup = files.map((f) => readFileSync(f))
const cardsIn = (buf) => JSON.parse(buf.toString()).cards
const before = cardsIn(backup[3])

const restore = (why) => {
  files.forEach((f, i) => writeFileSync(f, backup[i]))
  console.log(`Index des cartes : ${why} On garde celui du dépôt (${before} cartes).`)
}

const run = spawnSync(process.execPath, [fileURLToPath(new URL('./build-data.mjs', import.meta.url))], {
  stdio: ['ignore', 'ignore', 'inherit'],
  timeout: 10 * 60e3,
})

if (run.status !== 0) restore('la mise à jour a échoué.')
else {
  const after = cardsIn(readFileSync(files[3]))
  if (after < before * 0.95) restore(`TCGdex a renvoyé un index incomplet (${after} cartes).`)
  else console.log(`Index des cartes à jour : ${before} -> ${after} cartes.`)
}
