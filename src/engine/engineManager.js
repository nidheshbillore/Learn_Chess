// Holds two Stockfish instances:
//  - `opponent`: strength-limited, plays your moves
//  - `analyst`: full-strength, classifies every move and powers review
// Keeping them separate means analysis never disturbs the opponent's settings
// and the two can think in parallel.
import { StockfishEngine } from './StockfishEngine.js'

let opponent = null
let analyst = null
let initPromise = null

export async function getEngines() {
  if (initPromise) return initPromise
  initPromise = (async () => {
    opponent = new StockfishEngine()
    analyst = new StockfishEngine()
    await Promise.all([opponent.init(), analyst.init()])
    await analyst.setFullStrength()
    return { opponent, analyst }
  })()
  return initPromise
}

export function disposeEngines() {
  opponent?.terminate()
  analyst?.terminate()
  opponent = analyst = initPromise = null
}
