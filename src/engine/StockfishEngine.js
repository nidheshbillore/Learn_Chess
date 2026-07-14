// Thin promise-based wrapper around a Stockfish UCI worker.
//
// The single-threaded NNUE build is a self-contained Web Worker script that
// speaks UCI over postMessage. We serialize `go` commands so overlapping
// requests on one engine instance never interleave.

const ENGINE_URL = '/engine/stockfish-nnue-16-single.js'

export class StockfishEngine {
  constructor() {
    this.worker = new Worker(ENGINE_URL)
    this.ready = false
    this._listeners = new Set()
    this._queue = Promise.resolve() // serializes go-commands
    this.worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : e.data?.data
      if (typeof line !== 'string') return
      for (const fn of [...this._listeners]) fn(line)
    }
  }

  _on(fn) {
    this._listeners.add(fn)
    return () => this._listeners.delete(fn)
  }

  send(cmd) {
    this.worker.postMessage(cmd)
  }

  // Resolve once a line matching `predicate` arrives.
  _await(predicate, { collect } = {}) {
    return new Promise((resolve) => {
      const lines = []
      const off = this._on((line) => {
        if (collect) lines.push(line)
        if (predicate(line)) {
          off()
          resolve(collect ? lines : line)
        }
      })
    })
  }

  async init() {
    this.send('uci')
    await this._await((l) => l.startsWith('uciok'))
    this.send('setoption name Hash value 64')
    this.send('isready')
    await this._await((l) => l.startsWith('readyok'))
    this.ready = true
  }

  async isReady() {
    this.send('isready')
    await this._await((l) => l.startsWith('readyok'))
  }

  // Configure a human-like, beatable opponent. Elo range for SF16 is ~1320-3190.
  async setStrength({ elo, skill }) {
    if (typeof elo === 'number') {
      this.send('setoption name UCI_LimitStrength value true')
      this.send(`setoption name UCI_Elo value ${Math.round(elo)}`)
    } else {
      this.send('setoption name UCI_LimitStrength value false')
    }
    if (typeof skill === 'number') {
      this.send(`setoption name Skill Level value ${Math.round(skill)}`)
    }
    await this.isReady()
  }

  async setFullStrength() {
    this.send('setoption name UCI_LimitStrength value false')
    this.send('setoption name Skill Level value 20')
    await this.isReady()
  }

  // Ask the engine for the top N lines (candidate moves) per search.
  async setMultiPV(n) {
    this.send(`setoption name MultiPV value ${Math.max(1, n)}`)
    await this.isReady()
  }

  newGame() {
    this.send('ucinewgame')
  }

  // Run a search and return parsed result. Accepts either FEN or a moves list.
  // limit: { movetime } in ms or { depth }.
  go({ fen, moves, movetime, depth }, limit = {}) {
    const run = () =>
      new Promise((resolve) => {
        const byMpv = new Map() // multipv index -> latest parsed line
        const off = this._on((line) => {
          if (line.startsWith('info') && line.includes(' pv ')) {
            const parsed = parseInfo(line)
            if (parsed && parsed.pv.length) byMpv.set(parsed.multipv || 1, parsed)
          } else if (line.startsWith('bestmove')) {
            off()
            const m = line.split(/\s+/)
            const best = m[1] && m[1] !== '(none)' ? m[1] : null
            const ponder = m[3] || null
            const lines = [...byMpv.values()]
              .sort((a, b) => (a.multipv || 1) - (b.multipv || 1))
              .map((l) => ({ multipv: l.multipv || 1, scoreCp: l.scoreCp, mate: l.mate, move: l.pv[0] || null, pv: l.pv }))
            const top = lines[0] || { scoreCp: null, mate: null, depth: 0, pv: [] }
            resolve({ bestMove: best, ponder, scoreCp: top.scoreCp, mate: top.mate, depth: top.depth || 0, pv: top.pv || [], lines })
          }
        })
        if (fen) this.send(`position fen ${fen}`)
        else this.send(`position startpos${moves?.length ? ' moves ' + moves.join(' ') : ''}`)
        const mt = movetime ?? limit.movetime
        const dp = depth ?? limit.depth
        if (mt) this.send(`go movetime ${mt}`)
        else this.send(`go depth ${dp ?? 14}`)
      })
    // chain so two searches never overlap on the same engine
    const chained = this._queue.then(run, run)
    this._queue = chained.catch(() => {})
    return chained
  }

  stop() {
    this.send('stop')
  }

  terminate() {
    try {
      this.worker.terminate()
    } catch {}
    this._listeners.clear()
  }
}

// Parse a UCI "info ... score cp/mate ... pv ..." line.
export function parseInfo(line) {
  const tok = line.split(/\s+/)
  const out = { scoreCp: null, mate: null, depth: 0, multipv: 1, pv: [] }
  for (let i = 0; i < tok.length; i++) {
    const t = tok[i]
    if (t === 'depth') out.depth = parseInt(tok[i + 1], 10)
    else if (t === 'multipv') out.multipv = parseInt(tok[i + 1], 10)
    else if (t === 'score') {
      if (tok[i + 1] === 'cp') out.scoreCp = parseInt(tok[i + 2], 10)
      else if (tok[i + 1] === 'mate') out.mate = parseInt(tok[i + 2], 10)
    } else if (t === 'pv') {
      out.pv = tok.slice(i + 1)
      break
    }
  }
  return out
}
