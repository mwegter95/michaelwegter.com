import { useCallback, useEffect, useRef, useState } from 'react'
import { pathUpTo } from './lane'

const RATES = [0.1, 0.25, 0.5, 1]
const FRAME = 1 / 30

/** One shot's clip with the tracked path drawn over it as the ball travels. */
export default function Replay({ shot, src }) {
  const video = useRef(null)
  const canvas = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [showPath, setShowPath] = useState(true)
  const [failed, setFailed] = useState(false)

  const draw = useCallback((t) => {
    const c = canvas.current
    if (!c) return
    const { clientWidth: w, clientHeight: h } = c
    const k = Math.min(3, window.devicePixelRatio || 1)
    if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) {
      c.width = Math.round(w * k)
      c.height = Math.round(h * k)
    }
    const g = c.getContext('2d')
    if (!g) return
    g.setTransform(k, 0, 0, k, 0, 0)
    g.clearRect(0, 0, w, h)
    if (!showPath) return
    const pts = pathUpTo(shot.path, t)
    if (pts.length < 2) return
    g.lineCap = g.lineJoin = 'round'
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)))
    g.strokeStyle = 'rgba(0,0,0,.45)'
    g.lineWidth = 4
    g.stroke()
    g.strokeStyle = '#ffa521'
    g.lineWidth = 2.2
    g.stroke()
  }, [shot, showPath])

  // The path is timed against the frame on screen, not the player's clock,
  // where the browser says which frame that is.
  useEffect(() => {
    const v = video.current
    if (!v) return undefined
    let live = true
    let id
    const byFrame = 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    const tick = (_, frame) => {
      if (!live) return
      const t = frame?.mediaTime ?? v.currentTime
      draw(t)
      setTime(t)
      next()
    }
    const next = () => { id = byFrame ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick) }
    next()
    const redraw = () => draw(v.currentTime)
    redraw()
    window.addEventListener('resize', redraw)
    return () => {
      live = false
      if (byFrame) v.cancelVideoFrameCallback(id)
      else cancelAnimationFrame(id)
      window.removeEventListener('resize', redraw)
    }
  }, [draw])

  const toggle = useCallback(() => {
    const v = video.current
    if (!v) return
    if (!v.paused) return void v.pause()
    if (v.duration && v.currentTime >= v.duration - 0.05) v.currentTime = 0
    v.play().catch(() => {})
  }, [])

  const step = useCallback((dir) => {
    const v = video.current
    if (!v) return
    v.pause()
    v.currentTime = Math.min(Math.max(0, v.currentTime + dir * FRAME), v.duration || 0)
  }, [])

  const setSpeed = (r) => {
    setRate(r)
    if (video.current) video.current.playbackRate = r
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, button, a, dialog') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === ' ') { e.preventDefault(); toggle() }
      if (e.key === ',') step(-1)
      if (e.key === '.') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, step])

  return (
    <div className="bw-replay">
      <div className="bw-frame" style={{ aspectRatio: shot.aspect || 9 / 16 }}>
        <video ref={video} src={src} playsInline muted autoPlay preload="auto" onClick={toggle}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)}
          onLoadedMetadata={(e) => { setDuration(e.target.duration); e.target.playbackRate = rate }} />
        <canvas ref={canvas} aria-hidden="true" />
        {failed && <p className="bw-frame-note">The video didn’t load. Check your connection, then reload the page.</p>}
        {!failed && !playing && (time < 0.05 || time >= duration - 0.05) && <button type="button" className="bw-bigplay" onClick={toggle} aria-label="Play"><PlayIcon /></button>}
      </div>
      <input type="range" min="0" max={duration || 1} step="0.001" value={Math.min(time, duration || 1)} aria-label="Position in the clip"
        onChange={(e) => {
          const v = video.current
          if (!v) return
          v.pause()
          v.currentTime = Number(e.target.value)
          setTime(Number(e.target.value))
        }} />
      <div className="bw-controls">
        <button type="button" onClick={() => step(-1)} aria-label="Back one frame">‹</button>
        <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className="is-main">{playing ? <PauseIcon /> : <PlayIcon />}</button>
        <button type="button" onClick={() => step(1)} aria-label="Forward one frame">›</button>
        <span className="bw-rates" role="group" aria-label="Speed">
          {RATES.map((r) => (
            <button key={r} type="button" aria-pressed={rate === r} onClick={() => setSpeed(r)}>{r}×</button>
          ))}
        </span>
      </div>
      <div className="bw-replay-links">
        <button type="button" aria-pressed={showPath} onClick={() => setShowPath((s) => !s)}>{showPath ? 'Hide path' : 'Show path'}</button>
        <a href={`${src}?dl=1`}>Save video</a>
      </div>
    </div>
  )
}

const PlayIcon = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>
const PauseIcon = () => <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor" /></svg>
