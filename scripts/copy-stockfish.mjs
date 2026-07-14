// Copies a usable Stockfish build out of node_modules into public/engine/
// so the app can spawn it as a classic Web Worker (new Worker('/engine/...')).
//
// The `stockfish` npm package layout changes between versions, so we discover
// the files instead of hard-coding paths: we want a single-threaded build
// (no SharedArrayBuffer / no cross-origin-isolation requirement) for maximum
// robustness, preferring a .wasm build, falling back to asm.js.
import { existsSync, mkdirSync, readdirSync, copyFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcRoot = join(root, 'node_modules', 'stockfish', 'src')
const outDir = join(root, 'public', 'engine')

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, acc)
    else acc.push(p)
  }
  return acc
}

if (!existsSync(srcRoot)) {
  console.warn('[copy-stockfish] node_modules/stockfish/src not found; skipping. Run `npm install` first.')
  process.exit(0)
}

const files = walk(srcRoot)
// Candidate js loader files. Prefer single-threaded ("single"), avoid worker-only helpers.
const jsFiles = files.filter((f) => f.endsWith('.js'))

function score(f) {
  const n = f.toLowerCase()
  let s = 0
  if (n.includes('single')) s += 100 // single-threaded = no COOP/COEP needed
  if (n.includes('nnue')) s += 20 // strong eval
  if (n.includes('wasm')) s += 10
  if (n.includes('part')) s -= 1000 // split asm parts, skip
  if (n.includes('worker')) s -= 1000
  if (n.includes('.min.')) s += 1
  return s
}

const chosen = jsFiles.sort((a, b) => score(b) - score(a))[0]
if (!chosen) {
  console.warn('[copy-stockfish] no .js loader found in stockfish package; skipping.')
  process.exit(0)
}

mkdirSync(outDir, { recursive: true })

// Copy the chosen js and any sibling .wasm with the same basename prefix.
const base = chosen.replace(/\.js$/, '')
const baseName = base.split('/').pop()
const toCopy = files.filter((f) => f.split('/').pop().startsWith(baseName))

const copied = []
for (const f of toCopy) {
  const dest = join(outDir, f.split('/').pop())
  copyFileSync(f, dest)
  copied.push(f.split('/').pop())
}
// Always copy the chosen js even if prefix matching missed it.
const chosenDest = join(outDir, chosen.split('/').pop())
if (!existsSync(chosenDest)) {
  copyFileSync(chosen, chosenDest)
  copied.push(chosen.split('/').pop())
}

console.log('[copy-stockfish] engine file:', chosen.split('/').pop())
console.log('[copy-stockfish] copied to public/engine/:', copied.join(', '))
