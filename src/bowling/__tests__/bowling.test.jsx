import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import BowlingPage from '../BowlingPage'
import { callouts, laneRect, pathUpTo, toDiagram } from '../lane'
import { makeHash, median, readHash } from '../session'

const shot = (index, player, extra) => ({
  id: `S${index}`, index, player, game: 1, frame: index, ball: 1, result: 'missedStrike', label: 'Missed Strike', leave: '10 Pin',
  pinsDown: 9, standing: [10], split: false, metrics: { averageSpeed: 15, entryBoard: 17.5, arrows: 12 },
  route: [[20, 0], [12, 30], [18, 59]], carry: [], clip: `clip-${index}`, aspect: 0.5625, path: [[1, 0.5, 0.8], [2, 0.6, 0.4]], ...extra,
})
const session = {
  version: 1, rightHanded: true, metricSpeed: false, session: { name: 'Practice', date: '2026-12-22T02:02:26Z', center: 'Southtown', lane: 12 },
  tiles: [{ id: 'averageSpeed', title: 'Avg Speed', unit: 'mph', decimals: 1, explanation: 'How fast.' }, { id: 'revRate', title: 'Rev Rate', unit: 'rpm', decimals: 0, explanation: 'Spin.' }],
  players: [
    { id: 'AAAAAAAA-1', name: 'Mike', color: 0, games: [{ number: 1, total: 9, uncertain: false, complete: false, frames: [{ marks: ['9', '?'], shots: ['S1', null], total: 9, uncertain: true }] }] },
    { id: 'BBBBBBBB-2', name: 'Sam', color: 1, games: [] },
  ],
  shots: [shot(1, 'AAAAAAAA-1'), shot(2, 'BBBBBBBB-2'), shot(3, 'AAAAAAAA-1', { clip: undefined, standing: undefined, metrics: {}, route: [] })],
}

async function open(hash, reply = { ok: true, status: 200, json: async () => session }) {
  window.location.hash = hash
  vi.stubGlobal('fetch', vi.fn(async () => reply))
  await act(async () => { render(<BowlingPage />) })
}

beforeEach(() => {
  window.scrollTo = vi.fn()
  HTMLCanvasElement.prototype.getContext = () => null
  HTMLMediaElement.prototype.pause = vi.fn()
})
afterEach(() => { vi.unstubAllGlobals(); window.location.hash = '' })

test('the address round-trips', () => {
  expect(readHash('#tok/p/AAAAAAAA/s/3')).toEqual({ token: 'tok', player: 'AAAAAAAA', shot: 3 })
  expect(readHash('')).toEqual({ token: '', player: null, shot: null })
  expect(makeHash({ token: 'tok', player: 'AAAAAAAA', shot: 3 })).toBe('#tok/p/AAAAAAAA/s/3')
})

test('everyone first, then one bowler at a time', async () => {
  await open('#tok')
  expect(screen.getByRole('heading', { name: 'Practice' })).toBeInTheDocument()
  expect(document.querySelectorAll('.bw-shot')).toHaveLength(3)
  await act(async () => { window.location.hash = '#tok/p/bbbbbbbb'; window.dispatchEvent(new Event('hashchange')) })
  expect(document.querySelectorAll('.bw-shot')).toHaveLength(1)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a shot shows its video, numbers and place in the game, and pages within the bowler', async () => {
  await open('#tok/p/AAAAAAAA/s/1')
  expect(document.querySelector('video').src).toMatch(/\/s\/tok\/clips\/clip-1\.mp4$/)
  expect(screen.getByText('Avg Speed').closest('button')).toHaveTextContent('15.0mph')
  expect(screen.getByText('Rev Rate').closest('button')).toHaveTextContent('—')
  expect(screen.getByLabelText(/Open shot 1/)).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '#tok/p/AAAAAAAA/s/3')
  fireEvent.click(screen.getByText('Avg Speed'))
  expect(within(document.querySelector('dialog')).getByText('How fast.')).toBeInTheDocument()
})

test('a shot with no clip, path or numbers still opens', async () => {
  await open('#tok/s/3')
  expect(screen.getByText('No video was saved for this shot.')).toBeInTheDocument()
})

test('a dead link says so, a down server offers a retry', async () => {
  await open('#nope', { ok: false, status: 404, json: async () => ({}) })
  expect(screen.getByText('This link isn’t working')).toBeInTheDocument()
  document.body.innerHTML = ''
  await open('#tok', { ok: false, status: 530, json: async () => ({}) })
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

test('the drawn path ends at the ball, between samples', () => {
  const path = [[1, 0, 0], [2, 1, 0.5]]
  expect(pathUpTo(path, 0.5)).toEqual([])
  expect(pathUpTo(path, 1.5)).toEqual([[0, 0], [0.5, 0.25]])
  expect(pathUpTo(path, 9)).toHaveLength(2)
})

test('lane geometry: foul line at the bottom, right gutter on the right, labels apart', () => {
  const r = laneRect(200, 560)
  expect(toDiagram(0, 0, r)).toEqual([190, 560])
  const c = callouts({ ...shot(1), metrics: { arrows: 12, breakpointBoard: 11.8, breakpointDistance: 30, entryBoard: 17 } }, true, r, 11)
  expect(c).toHaveLength(3)
  for (const { box } of c) { expect(box.x).toBeGreaterThanOrEqual(r.x); expect(box.x + box.w).toBeLessThanOrEqual(r.x + r.w) }
  expect(median([3, undefined, 1, 2])).toBe(2)
})
