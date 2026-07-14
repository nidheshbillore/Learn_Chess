import { computeInsights, deriveNarratives } from '../insights/patterns.js'
import { LABELS } from '../lib/classify.js'
import { TIME_CONTROLS } from '../lib/timeControls.js'

export default function Dashboard({ games, profile, onReview }) {
  const s = computeInsights(games)
  const narratives = deriveNarratives(s)
  const avgAcc = s.accuracyAll.length
    ? Math.round((s.accuracyAll.reduce((a, b) => a + b, 0) / s.accuracyAll.length) * 10) / 10
    : 0

  const errorRows = [
    ['blunder', s.errors.blunder],
    ['mistake', s.errors.mistake],
    ['miss', s.errors.miss],
    ['inaccuracy', s.errors.inaccuracy],
  ]
  const maxErr = Math.max(1, ...errorRows.map((r) => r[1]))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid-3">
        <div className="panel">
          <h3>Record</h3>
          <div className="metric" style={{ background: 'transparent', padding: 0 }}>
            <div className="v">{s.wins}–{s.draws}–{s.losses}</div>
            <div className="l">{s.games} {s.games === 1 ? 'game' : 'games'} (W–D–L)</div>
          </div>
        </div>
        <div className="panel">
          <h3>Avg accuracy</h3>
          <div className="metric" style={{ background: 'transparent', padding: 0 }}>
            <div className="v">{avgAcc}%</div>
            <div className="l">across all games</div>
          </div>
        </div>
        <div className="panel">
          <h3>Ratings</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {Object.values(TIME_CONTROLS).map((t) => (
              <div key={t.key} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>{t.name}</span>
                <b>{profile.ratings[t.key].rating} <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 12 }}>±{profile.ratings[t.key].rd}</span></b>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <h2>How you play</h2>
          <ul className="insight-list">
            {narratives.map((n, i) => (
              <li key={i} dangerouslySetInnerHTML={{ __html: mdBold(n) }} />
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Error breakdown</h2>
          <div className="errbars">
            {errorRows.map(([k, v]) => (
              <div className="errbar-row" key={k}>
                <span style={{ color: LABELS[k].color, fontWeight: 600 }}>{LABELS[k].plural}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${(v / maxErr) * 100}%`, background: LABELS[k].color }} />
                </div>
                <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{v}</span>
              </div>
            ))}
          </div>
          <h3 style={{ marginTop: 18 }}>By phase (serious errors / moves)</h3>
          <div className="errbars">
            {['opening', 'middlegame', 'endgame'].map((p) => {
              const ph = s.byPhase[p]
              const serious = ph.blunder + ph.mistake + ph.miss
              const rate = ph.total ? Math.round((serious / ph.total) * 1000) / 10 : 0
              return (
                <div className="errbar-row" key={p}>
                  <span style={{ textTransform: 'capitalize' }}>{p}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.min(100, rate * 4)}%`, background: 'var(--warn)' }} />
                  </div>
                  <span style={{ textAlign: 'right' }}>{rate}%</span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="panel">
        <h2>Game history</h2>
        {games.length === 0 ? (
          <div className="empty">No games yet. Head to Play and start one.</div>
        ) : (
          <table className="games">
            <thead>
              <tr>
                <th>Date</th><th>Time</th><th>Color</th><th>Opponent</th><th>Opening</th>
                <th>Result</th><th>Acc.</th><th>Blunders</th><th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {games.map((g) => {
                const userWon = (g.userColor === 'white' && g.result === '1-0') || (g.userColor === 'black' && g.result === '0-1')
                const cls = g.result === '1/2-1/2' ? 'draw' : userWon ? 'win' : 'loss'
                const txt = g.result === '1/2-1/2' ? 'Draw' : userWon ? 'Win' : 'Loss'
                const delta = g.ratingAfter - g.ratingBefore
                return (
                  <tr key={g.id} onClick={() => onReview(g.id)}>
                    <td>{new Date(g.date).toLocaleDateString()}</td>
                    <td>{TIME_CONTROLS[g.timeControl]?.name}</td>
                    <td style={{ textTransform: 'capitalize' }}>{g.userColor}</td>
                    <td>{g.botElo}</td>
                    <td>{g.opening}</td>
                    <td><span className={`res-pill ${cls}`}>{txt}</span></td>
                    <td>{g.accuracy}%</td>
                    <td>{g.counts?.blunder ?? 0}</td>
                    <td style={{ color: delta >= 0 ? 'var(--good)' : 'var(--bad)' }}>
                      {delta >= 0 ? '+' : ''}{delta}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function mdBold(str) {
  const esc = str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}
