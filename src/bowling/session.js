// Reading a shared session: the API call, the address (#token/p/player/s/shot)
// and the few sums the page does itself.

const API = import.meta.env.VITE_BOWLING_API
  || (import.meta.env.DEV ? 'http://localhost:5050/bowling-share' : 'https://api.michaelwegter.com/bowling-share')

export async function loadSession(token, signal) {
  let res
  try {
    res = await fetch(`${API}/s/${encodeURIComponent(token)}`, { signal, referrerPolicy: 'no-referrer' })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw Object.assign(new Error('offline'), { kind: 'offline' })
  }
  if (!res.ok) throw Object.assign(new Error('gone'), { kind: res.status === 404 ? 'gone' : 'offline' })
  return res.json()
}

export const clipUrl = (token, clip) => `${API}/s/${encodeURIComponent(token)}/clips/${encodeURIComponent(clip)}.mp4`

export function readHash(hash) {
  const [token = '', ...rest] = hash.replace(/^#/, '').split('/')
  const out = { token, player: null, shot: null }
  for (let i = 0; i + 1 < rest.length; i += 2) {
    if (rest[i] === 'p') out.player = rest[i + 1]
    if (rest[i] === 's') out.shot = Number(rest[i + 1]) || null
  }
  return out
}

export function makeHash({ token, player, shot }) {
  return `#${token}${player ? `/p/${player}` : ''}${shot ? `/s/${shot}` : ''}`
}

/** A player's part of the address: the start of their id, enough within a session. */
export const playerKey = (p) => p.id.slice(0, 8)

export const RESULT_COLOR = {
  strike: '#2edb8a',
  missedStrike: '#4fa4ff',
  spare: '#af85ff',
  spareAttemptMissed: '#fb6666',
  foul: '#d9453e',
  unknown: '#7e8898',
}
const PLAYER_COLOR = ['#ffa521', '#4fb0ff', '#66d98f', '#f273a3', '#b391ff', '#fadb61']
export const playerColor = (p) => (p?.color === undefined || p?.color === null ? '#98a0ae' : PLAYER_COLOR[p.color % PLAYER_COLOR.length])

export function median(values) {
  const s = values.filter((v) => v !== undefined).sort((a, b) => a - b)
  if (!s.length) return undefined
  const n = s.length
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}

const SPEEDS = new Set(['launchSpeed', 'averageSpeed', 'impactSpeed', 'speedLoss'])

/** A metric as the app shows it, honouring the bowler's km/h setting. */
export function metric(session, id, value) {
  const tile = session.tiles.find((t) => t.id === id)
  if (value === undefined) return { value: '—', unit: tile?.unit ?? '' }
  const kmh = session.metricSpeed && SPEEDS.has(id)
  return { value: (kmh ? value * 1.60934 : value).toFixed(tile?.decimals ?? 1), unit: kmh ? 'km/h' : tile?.unit ?? '' }
}

export function summary(session, shots) {
  const first = shots.filter((s) => s.result === 'strike' || s.result === 'missedStrike').length
  const strikes = shots.filter((s) => s.result === 'strike').length
  const mid = (id, unit) => {
    const m = metric(session, id, median(shots.map((s) => s.metrics[id])))
    return m.value === '—' ? null : `${m.value}${unit ?? ` ${m.unit}`}`
  }
  return [
    ['Shots', String(shots.length)],
    ['Strikes', String(strikes)],
    ['Strike %', first ? `${Math.round((strikes / first) * 100)}%` : null],
    ['Median speed', mid('averageSpeed')],
    ['Median revs', mid('revRate')],
    ['Median entry', mid('entryBoard', '')],
    ['Median rotation', mid('axisRotation', '°')],
    ['Median tilt', mid('axisTilt', '°')],
  ].filter(([, v]) => v !== null)
}
