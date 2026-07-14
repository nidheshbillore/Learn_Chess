// Local persistence via IndexedDB. Everything stays on this machine.
import { openDB } from 'idb'
import { DEFAULT_RATING } from '../lib/glicko2.js'

const DB_NAME = 'chess-teacher'
const VERSION = 1

let dbPromise = null
function db() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('games')) {
          const s = database.createObjectStore('games', { keyPath: 'id', autoIncrement: true })
          s.createIndex('date', 'date')
          s.createIndex('timeControl', 'timeControl')
        }
        if (!database.objectStoreNames.contains('profile')) {
          database.createObjectStore('profile', { keyPath: 'id' })
        }
      },
    })
  }
  return dbPromise
}

const freshProfile = () => ({
  id: 'me',
  ratings: {
    blitz: { ...DEFAULT_RATING },
    rapid: { ...DEFAULT_RATING },
    classic: { ...DEFAULT_RATING },
  },
})

export async function getProfile() {
  const d = await db()
  let p = await d.get('profile', 'me')
  if (!p) {
    p = freshProfile()
    await d.put('profile', p)
  }
  return p
}

export async function saveProfile(profile) {
  const d = await db()
  await d.put('profile', profile)
  return profile
}

export async function saveGame(game) {
  const d = await db()
  const id = await d.add('games', game)
  return { ...game, id }
}

export async function getGames() {
  const d = await db()
  const all = await d.getAllFromIndex('games', 'date')
  return all.reverse() // newest first
}

export async function getGame(id) {
  const d = await db()
  return d.get('games', id)
}

export async function updateGame(game) {
  const d = await db()
  await d.put('games', game)
  return game
}

export async function deleteGame(id) {
  const d = await db()
  await d.delete('games', id)
}

export async function resetEverything() {
  const d = await db()
  await d.clear('games')
  await d.put('profile', freshProfile())
}
