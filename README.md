# Chess Teacher

A personal chess coach that runs entirely in your browser. Play against an
adaptive bot that's always pitched a little above your level, get every move
graded live (blunder / mistake / inaccuracy / miss), build a Glicko-2 rating
comparable to global standards, and review your patterns over time.

Everything is local — games and ratings live in your browser's IndexedDB. No
account, no server, no data leaves your machine.

## Features

- **Play vs an engine** with three time controls: Blitz (5'), Rapid (10'),
  Classical (30').
- **In-game move review.** Step back/forward through the game while the clock
  keeps running (← / → / Go Live), with the viewed move shown as `from→to`. The
  last move played is highlighted on the board (from + to squares) and auto-fades
  after 2 seconds; while browsing, the viewed move stays highlighted.
- **Captured pieces** for both sides are shown in trays beside each player's
  clock, with a material-advantage badge (e.g. `+1`).
- **Live move grading.** Each of your moves is classified in real time using a
  win-probability model (the same approach Lichess uses): Best, Great, Good,
  Book, Inaccuracy, Mistake, Miss, Blunder.
- **Live coach (turn-by-turn).** After every move you get a feedback card: its
  grade, the win-chance swing (e.g. 53% → 31%), and a plain-English explanation
  of the move's *impact* ("It lets the bot play dxc4, winning your bishop"). It
  grades and explains the move you played — it does not propose alternative
  moves. Step back with the in-game navigator to see the feedback for any
  earlier move.
- **Adaptive difficulty.** The bot's strength is always set above your current
  rating (gap scaled by time control and rating confidence), so every game is a
  stretch. See `src/lib/adaptive.js`.
- **Glicko-2 rating** per time control, directly comparable to Lichess/FIDE-ish
  numbers. See `src/lib/glicko2.js`.
- **Play with Coach.** A relaxed coached game with a different clock model:
  - *Per-move clock* (not a total game clock) that **resets every move** —
    configurable 30s / 1 / 2 / 3 / 5 min.
  - The coach **talks through every move** — full feedback on yours (grade +
    impact), and a spoken explanation of each of its own.
  - **One-move rewind** to retake your last move and try a different idea.
  - A **scorecard** blending move accuracy with how fast you moved.
  - **Time penalty:** running over the per-move budget cuts it 10% for all
    later moves and dents your score. See [useCoachGame.js](src/play/useCoachGame.js).
- **Learn tab (guided lessons).** A coach that talks you through practice:
  - *Openings* — interactive walkthroughs of 12 classic openings (Italian, Ruy
    López, Queen’s Gambit, London, Sicilian Najdorf, Caro-Kann, Scotch, Vienna,
    English, King’s Indian, Nimzo-Indian, Scandinavian). You play your side move
    by move; the coach explains the *idea* behind each move, accepts or corrects
    your moves, and offers hints. See [lessons.js](src/lib/lessons.js).
  - *Play on from here* — when a lesson ends, continue into a full free game
    from the opening position against an adaptive bot, coached move by move
    (separate from the scripted lesson). See
    [useOpeningPractice.js](src/learn/useOpeningPractice.js).
  - *Board Vision* — a timed name-the-square drill (notation hidden) that trains
    you to see the board instantly and think faster.
- **Audio.** A coach *voice* reads the Learn narration aloud via the browser's
  built-in text-to-speech, and synthesized move/capture/check/castle/game-end
  sounds play in Play and Learn (Web Audio API — no sound files). Both have
  on/off toggles in the header; preferences persist. See
  [speech.js](src/lib/speech.js) and [audio.js](src/lib/audio.js).
- **Insights dashboard.** Aggregates all your games into "how you play":
  most-common error type, weakest game phase, time-trouble tendencies,
  fast-move blundering, color performance, best/worst openings.
- **Post-game review.** Step through any game with an eval graph and the same
  feedback cards as live play (grade, win-swing, impact). "Run deep analysis"
  re-grades both sides at higher depth.
- **On-board visuals.** The move you played is drawn as an arrow colored by its
  grade, in both live play and review, with a color legend (Best, Good, Okay,
  Inaccuracy, Mistake, Miss, Blunder).

## Keyboard shortcuts

A contextual shortcut index is pinned to the bottom of the screen. None of the
shortcuts play moves on the board — they only drive navigation and actions.

- **Anywhere:** `1` Play · `2` Coach · `3` Learn · `4` Insights · `M` sound on/off · `V` voice on/off
- **Play:** `←`/`→` browse move history · `↓` go live · `Enter` start game · `R` resign · `N` new game
- **Coach:** `Enter` start · `Z` rewind · `R` end · `N` new game
- **Learn:** `Enter` next / begin · `H` hint · `Esc` back
- **Review:** `←`/`→` step · `Home`/`End` first / last · `Esc` back

Defined in [shortcuts.js](src/lib/shortcuts.js) with a small [useHotkeys](src/lib/useHotkeys.js) hook.

## Running it

```bash
npm install     # also copies the Stockfish engine into public/engine/
npm run dev     # http://localhost:5173
```

Build for static hosting:

```bash
npm run build && npm run preview
```

## How it works

- **Engine:** Stockfish 16 (NNUE, single-threaded WASM build) runs in a Web
  Worker — see `src/engine/`. Two instances are used: a strength-limited
  *opponent* and a full-strength *analyst* that grades moves and powers review.
  The dev/preview servers send cross-origin-isolation headers
  (`vite.config.js`) so the multi-threaded build can also be dropped in later.
- **Rules & state:** [chess.js](https://github.com/jhlywa/chess.js).
- **Board UI:** [react-chessboard](https://github.com/Clariity/react-chessboard)
  (drag or click-to-move).
- **Move classification:** `src/lib/classify.js` converts centipawn evals to win
  percentages and grades the drop between the best move and the move played.

## Project layout

```
src/
  engine/        Stockfish worker wrapper + two-engine manager
  lib/           classify, glicko2, adaptive, openings, timeControls
  play/          usePlay — the core game loop (clocks, bot, live grading)
  learn/         OpeningTrainer + CoordinateTrainer (guided lessons)
  insights/      patterns — aggregates games into narratives
  storage/       IndexedDB persistence
  components/    EvalBar, Clock, MoveList, EvalGraph
  views/         PlayView, LearnView, Dashboard, ReviewView
scripts/
  copy-stockfish.mjs   copies the engine build into public/engine/ on install
```

## Notes

- The app intentionally does **not** use React StrictMode: it coordinates
  long-lived imperative resources (engine workers, clock intervals, an async
  move loop) through refs, and StrictMode's dev-only double-invocation of
  effects would spawn duplicates.
- Opening detection (`src/lib/openings.js`) uses a compact prefix table — common
  club lines, not an exhaustive ECO database.
