// LaneGuide's lane drawing, in numbers: where things sit on the diagram and
// where the callouts go. Matches LaneDiagramView.swift and LaneGeometry.swift
// in the LaneGuide app. Lane x is inches from the right edge, y is feet from
// the foul line.

export const LANE_IN = 41.5
export const BOARD_IN = LANE_IN / 39
const HEAD_PIN_FT = 60
const DECK_END_FT = 62.85
const PIN_BAND = 0.15   // top of the diagram, for the pin deck
const DECK_TOP = 0.035

export const xInches = (board, rightHanded = true) => ((rightHanded ? board : 40 - board) - 0.5) * BOARD_IN

const row = 10.3923 / 12
const mid = LANE_IN / 2
export const PINS = [
  [mid, 60], [mid + 6, 60 + row], [mid - 6, 60 + row], [mid + 12, 60 + 2 * row], [mid, 60 + 2 * row],
  [mid - 12, 60 + 2 * row], [mid + 18, 60 + 3 * row], [mid + 6, 60 + 3 * row], [mid - 6, 60 + 3 * row], [mid - 18, 60 + 3 * row],
]

export const arrowTip = (board) => 16 - 0.1 * Math.abs(board - 20)

/** The lane inside a w × h drawing: a little slack each side, so a gutter ball shows. */
export function laneRect(w, h) {
  return { x: w * 0.05, y: 0, w: w * 0.9, h }
}

/** Lane → diagram. The deck is stretched about three times, so carry is visible. */
export function toDiagram(x, y, r) {
  const fy = y <= HEAD_PIN_FT
    ? PIN_BAND + (1 - PIN_BAND) * (1 - y / HEAD_PIN_FT)
    : PIN_BAND - (PIN_BAND - DECK_TOP) * Math.min(1, (y - HEAD_PIN_FT) / (DECK_END_FT - HEAD_PIN_FT))
  return [r.x + (1 - x / LANE_IN) * r.w, r.y + fy * r.h]
}

export const deckLine = (r) => r.y + r.h * PIN_BAND

function routeAt(route, y) {
  for (let i = 1; i < route.length; i++) {
    const [ax, ay] = route[i - 1]
    const [bx, by] = route[i]
    if (ay <= y && by >= y) return by - ay < 1e-9 ? ax : ax + ((bx - ax) * (y - ay)) / (by - ay)
  }
  return null
}

const overlaps = (a, b, pad) =>
  a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y
const holds = (r, [x, y], pad) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad
const nearest = (r, [x, y]) => [Math.min(Math.max(x, r.x), r.x + r.w), Math.min(Math.max(y, r.y), r.y + r.h)]

/**
 * Arrows, breakpoint and entry labels for one shot, each placed where it covers
 * the least of the path. Returns boxes with the point on the path they name.
 */
export function callouts(shot, rightHanded, r, size) {
  const m = shot.metrics
  const route = shot.route
  const anchor = (board, feet) => {
    const x = xInches(board, rightHanded)
    const on = routeAt(route, feet)
    return toDiagram(on !== null && Math.abs(on - x) <= 2 * BOARD_IN ? on : x, feet, r)
  }
  const end = route.length ? route[route.length - 1][1] : HEAD_PIN_FT
  const items = []
  if (m.arrows !== undefined) items.push(['ARROWS', m.arrows.toFixed(1), anchor(m.arrows, 15)])
  if (m.breakpointBoard !== undefined && m.breakpointDistance !== undefined) {
    items.push(['BREAKPOINT', `${m.breakpointBoard.toFixed(1)} · ${m.breakpointDistance.toFixed(0)} ft`, anchor(m.breakpointBoard, m.breakpointDistance)])
  }
  if (m.entryBoard !== undefined) items.push(['ENTRY', m.entryBoard.toFixed(1), anchor(m.entryBoard, Math.min(60, end))])

  const line = route.map(([x, y]) => toDiagram(x, y, r))
  const top = deckLine(r) + 2
  const h = size * 2.3
  const gap = size * 0.9
  const placed = []
  return items.map(([title, value, a]) => {
    const w = Math.min(r.w - 4, Math.max(title.length * size * 0.52, value.length * size * 0.6) + size)
    let best = null
    let bestScore = Infinity
    for (const side of [-1, 1]) {
      for (const dy of [-h / 2, -h - gap * 0.4, gap * 0.4]) {
        const box = {
          x: Math.min(Math.max(side < 0 ? a[0] - gap - w : a[0] + gap, r.x + 2), r.x + r.w - 2 - w),
          y: Math.min(Math.max(a[1] + dy, top), r.y + r.h - size * 1.7 - h),
          w, h,
        }
        const n = nearest(box, a)
        const score = (holds(box, a, 2) ? 10000 : 0)
          + placed.filter((p) => overlaps(box, p, 3)).length * 5000
          + line.filter((p) => holds(box, p, 2)).length * 40
          + Math.hypot(n[0] - a[0], n[1] - a[1])
        if (score < bestScore) { bestScore = score; best = box }
      }
    }
    placed.push(best)
    return { title, value, box: best, anchor: a, from: nearest(best, a) }
  })
}

/** Path over the video up to `t`: the points passed, then where the ball is now. */
export function pathUpTo(path, t) {
  const out = []
  for (let i = 0; i < path.length; i++) {
    const [pt, x, y] = path[i]
    if (pt <= t) { out.push([x, y]); continue }
    if (i > 0) {
      const [qt, qx, qy] = path[i - 1]
      const f = (t - qt) / (pt - qt)
      out.push([qx + (x - qx) * f, qy + (y - qy) * f])
    }
    break
  }
  return out
}
