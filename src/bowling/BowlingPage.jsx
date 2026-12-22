import { useEffect, useMemo, useRef, useState } from 'react'
import LaneDiagram from './LaneDiagram'
import Replay from './Replay'
import { clipUrl, loadSession, makeHash, metric, playerColor, playerKey, readHash, RESULT_COLOR, summary } from './session'
import './bowling.css'

// A LaneGuide session shared by private link: /bowling/#<token>. Nothing on the
// site links here. Data and clips come from mw-backend's /bowling-share.

const MARK_COLOR = { X: RESULT_COLOR.strike, '/': RESULT_COLOR.spare, '?': RESULT_COLOR.foul }

function useAddress() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const on = () => setHash(window.location.hash)
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return useMemo(() => readHash(hash), [hash])
}

function Frame({ n, frame, address, shotsById, current }) {
  const slots = n === 10 ? 3 : 2
  return (
    <div className={`bw-fr${n === 10 ? ' is-tenth' : ''}`}>
      <span className="bw-fr-n">{n}</span>
      <span className="bw-fr-balls">
        {Array.from({ length: slots }, (_, i) => {
          const mark = frame?.marks[i] ?? ''
          const shot = shotsById.get(frame?.shots[i])
          const style = { color: MARK_COLOR[mark] }
          return shot
            ? <a key={i} href={makeHash({ ...address, shot: shot.index })} style={style} aria-current={shot.id === current ? 'true' : undefined}
                aria-label={`Frame ${n}, ball ${i + 1}: ${mark}. Open shot ${shot.index}`}>{mark}</a>
            : <span key={i} style={style}>{mark}</span>
        })}
      </span>
      <span className="bw-fr-total">{frame?.total ?? ''}{frame?.uncertain && frame.total !== undefined ? '?' : ''}</span>
    </div>
  )
}

function GameRow({ player, game, address, shotsById, current, linkName }) {
  const scroller = useRef(null)
  // Open on the frame being looked at, or the latest one.
  useEffect(() => {
    const el = scroller.current
    const target = el?.querySelector('[aria-current]')?.closest('.bw-fr') ?? el?.children[Math.max(0, game.frames.length - 1)]
    if (el && target) el.scrollLeft = target.offsetLeft - el.offsetLeft - el.clientWidth + target.offsetWidth + 40
  }, [game, current])
  const name = <><i style={{ background: playerColor(player) }} />{player.name}</>
  return (
    <section className="bw-game" aria-label={`${player.name}, game ${game.number}`}>
      <header>
        {linkName ? <a className="bw-name" href={makeHash({ token: address.token, player: playerKey(player) })}>{name}</a> : <span className="bw-name">{name}</span>}
        <span className="bw-dim">Game {game.number}{game.complete ? '' : ' · unfinished'}</span>
        <strong>{game.total ?? '–'}{game.uncertain ? '?' : ''}</strong>
      </header>
      <div className="bw-frames" ref={scroller}>
        {Array.from({ length: 10 }, (_, i) => (
          <Frame key={i} n={i + 1} frame={game.frames[i]} address={address} shotsById={shotsById} current={current} />
        ))}
      </div>
    </section>
  )
}

function Rack({ standing }) {
  const rows = [[7, 8, 9, 10], [4, 5, 6], [2, 3], [1]]
  return (
    <div className="bw-rack" role="img" aria-label={standing.length ? `Standing: ${standing.join(', ')}` : 'All pins down'}>
      {rows.map((row) => <div key={row[0]}>{row.map((p) => <span key={p} className={standing.includes(p) ? 'is-up' : ''}>{p}</span>)}</div>)}
    </div>
  )
}

function ShotRow({ session, shot, player, address, showPlayer }) {
  const bits = ['averageSpeed', 'revRate', 'entryBoard'].map((id) => {
    if (shot.metrics[id] === undefined) return null
    const m = metric(session, id, shot.metrics[id])
    return id === 'entryBoard' ? `entry ${m.value}` : `${m.value} ${m.unit}`
  }).filter(Boolean)
  return (
    <li>
      <a className="bw-shot" href={makeHash({ ...address, shot: shot.index })}>
        <span className="bw-shot-n">{shot.index}</span>
        <i style={{ background: RESULT_COLOR[shot.result] }} />
        <span className="bw-shot-main">
          <b>{shot.leave}</b>
          <span className="bw-dim">
            {showPlayer && <em style={{ color: playerColor(player) }}>{player?.name}</em>}
            {shot.frame ? `Game ${shot.game}, frame ${shot.frame}` : 'Not scored'}
          </span>
          <span className="bw-dim">{bits.join(' · ')}</span>
        </span>
        <span className="bw-shot-go">{shot.clip ? '▶' : '›'}</span>
      </a>
    </li>
  )
}

function Overview({ session, address, player, shots, byId, playersById }) {
  const results = [...new Set(shots.map((s) => s.result))]
  const label = { strike: 'Strike', missedStrike: 'Leave', spare: 'Spare', spareAttemptMissed: 'Open', foul: 'Foul', unknown: 'Not scored' }
  const shown = player ? [player] : session.players
  return (
    <>
      {session.players.length > 1 && (
        <nav className="bw-tabs" aria-label="Bowler">
          <a href={makeHash({ token: address.token })} aria-current={player ? undefined : 'page'}>Everyone</a>
          {session.players.map((p) => (
            <a key={p.id} href={makeHash({ token: address.token, player: playerKey(p) })} aria-current={p === player ? 'page' : undefined}>
              <i style={{ background: playerColor(p) }} />{p.name}
            </a>
          ))}
        </nav>
      )}
      <div className="bw-games">
        {shown.flatMap((p) => p.games.map((g) => (
          <GameRow key={`${p.id}-${g.number}`} player={p} game={g} address={address} shotsById={byId} linkName={!player && session.players.length > 1} />
        )))}
      </div>
      <dl className="bw-sums">
        {summary(session, shots).map(([k, v]) => <div key={k}><dd>{v}</dd><dt>{k}</dt></div>)}
      </dl>
      <div className="bw-split">
        <div className="bw-paths">
          <LaneDiagram shots={shots} rightHanded={session.rightHanded} onPick={(s) => { window.location.hash = makeHash({ ...address, shot: s.index }) }} />
          <ul className="bw-legend">{results.map((r) => <li key={r}><i style={{ background: RESULT_COLOR[r] }} />{label[r]}</li>)}</ul>
        </div>
        <div className="bw-list">
          <h2>Shots</h2>
          <ol>{shots.map((s) => <ShotRow key={s.id} session={session} shot={s} player={playersById.get(s.player)} address={address} showPlayer={!player && session.players.length > 1} />)}</ol>
        </div>
      </div>
    </>
  )
}

function Shot({ session, address, shot, shots, byId, playersById }) {
  const [tile, setTile] = useState(null)
  const dialog = useRef(null)
  const player = playersById.get(shot.player)
  const game = player?.games.find((g) => g.number === shot.game)
  const i = shots.indexOf(shot)
  const prev = shots[i - 1]
  const next = shots[i + 1]
  const to = (s) => makeHash({ ...address, shot: s.index })

  useEffect(() => { if (tile) dialog.current?.showModal?.() }, [tile])
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, dialog') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowLeft' && prev) window.location.hash = to(prev)
      if (e.key === 'ArrowRight' && next) window.location.hash = to(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      <nav className="bw-pager" aria-label="Shots">
        <a href={makeHash({ ...address, shot: null })}>‹ All shots</a>
        <span>
          {prev ? <a href={to(prev)}>Previous</a> : <span className="is-off">Previous</span>}
          {next ? <a href={to(next)}>Next</a> : <span className="is-off">Next</span>}
        </span>
      </nav>
      <div className="bw-shot-head">
        <h2>Shot {shot.index}</h2>
        <span className="bw-name"><i style={{ background: playerColor(player) }} />{player?.name}</span>
      </div>
      <div className="bw-detail">
        <div className={`bw-media${shot.clip ? '' : ' no-clip'}`}>
          {shot.clip
            ? <Replay key={shot.id} shot={shot} src={clipUrl(address.token, shot.clip)} />
            : <p className="bw-noclip">No video was saved for this shot.</p>}
          {/* Beside the video it is drawn narrower, so its labels stay readable on a phone. */}
          {shot.route.length > 1 && <LaneDiagram shots={[shot]} rightHanded={session.rightHanded} {...(shot.clip ? { width: 130, height: 470 } : {})} />}
        </div>
        <div className="bw-numbers">
          {game && <GameRow player={player} game={game} address={address} shotsById={byId} current={shot.id} />}
          <div className="bw-leave">
            <div>
              <b>{shot.leave}</b>{shot.split && <span className="bw-split-tag">Split</span>}
              <p className="bw-dim">{shot.ball === 2 ? 'Second ball' : 'First ball'}{shot.pinsDown !== undefined ? ` · ${shot.pinsDown} of 10 down` : ''}</p>
            </div>
            {shot.standing && <Rack standing={shot.standing} />}
          </div>
          <div className="bw-tiles">
            {session.tiles.map((t) => {
              const m = metric(session, t.id, shot.metrics[t.id])
              return (
                <button key={t.id} type="button" onClick={() => setTile(t)}>
                  <span>{t.title}</span><strong>{m.value}<small>{m.value === '—' ? '' : m.unit}</small></strong>
                </button>
              )
            })}
          </div>
          <p className="bw-dim bw-hint">Tap a number to see what it means.</p>
        </div>
      </div>
      {tile && (
        <dialog ref={dialog} className="bw-info" onClose={() => setTile(null)} onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}>
          <h3>{tile.title}</h3>
          <p>{tile.explanation}</p>
          <button type="button" onClick={() => dialog.current.close()}>Done</button>
        </dialog>
      )}
    </>
  )
}

function Message({ title, children }) {
  return <div className="bw bw-message"><div><h1>{title}</h1>{children}</div></div>
}

export default function BowlingPage() {
  const address = useAddress()
  const { token } = address
  const [state, setState] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!token) { setState({ status: 'gone' }); return undefined }
    const stop = new AbortController()
    setState({ status: 'loading' })
    loadSession(token, stop.signal)
      .then((session) => setState({ status: 'ready', session }))
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: e.kind === 'gone' ? 'gone' : 'offline' }) })
    return () => stop.abort()
  }, [token, attempt])

  const session = state.session
  useEffect(() => { document.title = session ? `${session.session.name} · Bowling` : 'Shared bowling session' }, [session])
  useEffect(() => { window.scrollTo(0, 0) }, [address.shot, address.player])

  const maps = useMemo(() => session && {
    byId: new Map(session.shots.map((s) => [s.id, s])),
    playersById: new Map(session.players.map((p) => [p.id, p])),
  }, [session])

  if (state.status === 'loading') return <Message title="Loading the session…" />
  if (state.status === 'gone') return <Message title="This link isn’t working"><p>It may have been turned off, or part of it may be missing. Ask whoever sent it for a new one.</p></Message>
  if (state.status === 'offline') return (
    <Message title="Couldn’t load the session">
      <p>The server isn’t answering right now.</p>
      <button type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
    </Message>
  )

  const info = session.session
  const player = session.players.find((p) => address.player && playerKey(p).toLowerCase() === address.player.toLowerCase())
  const shots = session.shots.filter((s) => !player || s.player === player.id)
  const shot = shots.find((s) => s.index === address.shot)
  const when = new Date(info.date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const view = { session, shots, ...maps }

  return (
    <div className="bw">
      <header className="bw-head">
        <h1>{info.name}</h1>
        <p>{[when, info.center, info.lane ? `Lane ${info.lane}` : ''].filter(Boolean).join(' · ')}</p>
      </header>
      {shot ? <Shot {...view} address={address} shot={shot} /> : <Overview {...view} address={{ ...address, shot: null }} player={player} />}
      <footer className="bw-foot">Tracked with LaneGuide</footer>
    </div>
  )
}
