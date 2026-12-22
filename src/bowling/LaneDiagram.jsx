import { arrowTip, callouts, deckLine, laneRect, PINS, toDiagram, xInches } from './lane'
import { RESULT_COLOR } from './session'

const d = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** Top-down lane with one shot's path and its numbers, or a whole set of paths. */
export default function LaneDiagram({ shots, rightHanded, width = 200, height = 560, onPick }) {
  const r = laneRect(width, height)
  const at = (x, y) => toDiagram(x, y, r)
  const one = shots.length === 1 ? shots[0] : null
  const size = 11
  const labels = one ? callouts(one, rightHanded, r, size) : []
  const small = r.w / 26
  const y15 = at(0, 15)[1]
  const seams = [5, 10, 15, 20, 25, 30, 35]

  return (
    <svg className="bw-lane" viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={one ? `Lane path of shot ${one.index}` : `Lane paths of ${shots.length} shots`}>
      <defs>
        <linearGradient id="bw-wood" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#d6b37a" /><stop offset="1" stopColor="#b38d57" />
        </linearGradient>
      </defs>
      <rect x={r.x} y="1" width={r.w} height={r.h - 2} rx="6" fill="url(#bw-wood)" stroke="#ffa521" strokeOpacity=".55" strokeWidth="1.5" />
      {seams.map((b) => {
        const x = at(xInches(b), 0)[0]
        const [, tip] = at(0, arrowTip(b))
        const [, base] = at(0, arrowTip(b) - 0.5)
        const half = (r.w / 39) * 0.9
        return (
          <g key={b}>
            <line x1={x} x2={x} y1="2" y2={r.h - 2} stroke="#000" strokeOpacity=".1" strokeWidth=".5" />
            <path d={`M${x - half} ${base}L${x} ${tip}L${x + half} ${base}Z`} fill="#000" fillOpacity=".4" />
            <text x={at(xInches(b, rightHanded), 0)[0]} y={r.h - 6} fontSize={small} textAnchor="middle" fill="#000" fillOpacity=".5" fontWeight="600">{b}</text>
          </g>
        )
      })}
      <line x1={r.x} x2={r.x + r.w} y1={y15} y2={y15} stroke="#c22" strokeOpacity=".55" strokeDasharray="3 3" />
      <text x={r.x + 4} y={y15 - 4} fontSize={small} fill="#a11" fontWeight="700">15 ft</text>
      <line x1={r.x} x2={r.x + r.w} y1={deckLine(r)} y2={deckLine(r)} stroke="#000" strokeOpacity=".25" />
      <line x1={r.x + 2} x2={r.x + r.w - 2} y1={r.h - 2} y2={r.h - 2} stroke="#d9453e" strokeWidth="2" />
      {PINS.map(([x, y], i) => {
        const [cx, cy] = at(x, y)
        const up = !one || !one.standing || one.standing.includes(i + 1)
        return <circle key={i} cx={cx} cy={cy} r={r.w / 30} fill={up ? '#fff' : 'none'} stroke={up ? '#d9453e' : '#fff'} strokeOpacity={up ? 0.5 : 0.55} />
      })}
      {shots.map((s) => {
        if (s.route.length < 2) return null
        const color = RESULT_COLOR[s.result]
        const route = d(s.route.map(([x, y]) => at(x, y)))
        const carry = s.carry.length ? d([s.route[s.route.length - 1], ...s.carry].map(([x, y]) => at(x, y))) : null
        return (
          <g key={s.id} fill="none" strokeLinecap="round" strokeLinejoin="round" className={onPick ? 'bw-lane-path' : undefined}
            onClick={onPick ? () => onPick(s) : undefined}>
            <path d={route} stroke="#0e1014" strokeOpacity=".35" strokeWidth={one ? 5 : 3} />
            <path d={route} stroke={color} strokeWidth={one ? 3 : 1.8} />
            {carry && <path d={carry} stroke="#ff8535" strokeWidth={one ? 2.4 : 1.4} strokeDasharray="3 3" />}
            {onPick && <path d={route} stroke="transparent" strokeWidth="14" pointerEvents="stroke"><title>{`Shot ${s.index}: ${s.leave}`}</title></path>}
          </g>
        )
      })}
      {labels.map((c) => (
        <g key={c.title}>
          <line x1={c.from[0]} y1={c.from[1]} x2={c.anchor[0]} y2={c.anchor[1]} stroke="#000" strokeOpacity=".45" strokeWidth="2.6" />
          <line x1={c.from[0]} y1={c.from[1]} x2={c.anchor[0]} y2={c.anchor[1]} stroke="#fff" strokeWidth="1.2" />
          <circle cx={c.anchor[0]} cy={c.anchor[1]} r="3.2" fill="#fff" stroke="#000" strokeOpacity=".7" />
          <rect x={c.box.x} y={c.box.y} width={c.box.w} height={c.box.h} rx="5" fill="#000" fillOpacity=".82" stroke="#ffa521" strokeOpacity=".55" strokeWidth=".75" />
          <text x={c.box.x + c.box.w / 2} y={c.box.y + size * 0.85} fontSize={size * 0.66} fontWeight="800" fill="#ffa521" textAnchor="middle">{c.title}</text>
          <text x={c.box.x + c.box.w / 2} y={c.box.y + size * 1.95} fontSize={size} fontWeight="700" fill="#fff" textAnchor="middle">{c.value}</text>
        </g>
      ))}
    </svg>
  )
}
