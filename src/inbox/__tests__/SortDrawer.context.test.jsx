import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SiteAuthProvider } from '../../auth/SiteAuth'
import { Inbox } from '../InboxPage'
import { createMockApi } from '../mock'
import { groupTokens, lanesFor } from '../components/SortDrawer'

// wegter-pc's LM Studio runs the groups it is sent together, in one shared context. When they overrun it,
// llama.cpp stops every one of them with "Context size has been exceeded." (2026-11-22).

const REVIEW = 'Nothing has changed in Gmail yet. Adjust anything that looks off, then apply.'

function renderInbox(api) {
  render(
    <SiteAuthProvider>
      <MemoryRouter initialEntries={['/apps/inbox']}>
        <Inbox api={api} localAi={api.localAi} demo={false} />
      </MemoryRouter>
    </SiteAuthProvider>,
  )
}

/** A mock api whose wegter-pc reports `health` extras and counts how many sort calls overlap. */
function pcApi(extra = {}, sortImpl) {
  const api = createMockApi({ delay: 0 })
  const health = api.localAi.health
  api.localAi.health = async () => ({ ...(await health()), ...extra })
  const real = api.localAi.sort
  const seen = { inFlight: 0, most: 0, calls: 0 }
  api.localAi.sort = async (part, signal) => {
    const n = ++seen.calls
    seen.inFlight++
    seen.most = Math.max(seen.most, seen.inFlight)
    try {
      await new Promise((r) => setTimeout(r, 15))
      return sortImpl ? await sortImpl(part, signal, n, real) : await real(part, signal)
    } finally {
      seen.inFlight--
    }
  }
  return { api, seen }
}

async function sortOnPc(readyText = /wegter-pc is ready/) {
  await screen.findByText('Thanksgiving plans')
  fireEvent.click(screen.getByRole('button', { name: /Sort 23 new/ }))
  fireEvent.click(screen.getByRole('tab', { name: 'Sort on wegter-pc' }))
  await screen.findByText(readyText)
  fireEvent.click(screen.getByRole('button', { name: 'Sort 50 emails on wegter-pc' }))
}

const contextFull = () => Object.assign(new Error('LM Studio ran out of context.'), { status: 424, body: { code: 'context_full' } })

describe('Sorting on wegter-pc within LM Studio’s context', () => {
  it('counts a group’s tokens on the safe side, with room for the answer', () => {
    const part = { prompt: 'p'.repeat(3000), emails: 'e'.repeat(12000), ids: Array.from({ length: 8 }, (_, i) => `t${i}`) }
    expect(groupTokens(part)).toBe(5000 + 200 + 800)
  })

  it('sends only as many groups at once as fit in the loaded context', () => {
    const group = { prompt: 'p'.repeat(3000), emails: 'e'.repeat(12000), ids: Array.from({ length: 8 }, (_, i) => `t${i}`) }
    const groups = Array(7).fill(group)   // 6,000 tokens each
    expect(lanesFor({ parallel: 4, context: 32768 }, groups)).toBe(4)
    expect(lanesFor({ parallel: 4, context: 16384 }, groups)).toBe(2)
    expect(lanesFor({ parallel: 4, context: 4096 }, groups)).toBe(1)
    expect(lanesFor({ parallel: 4 }, groups)).toBe(4)              // LM Studio didn't say
    expect(lanesFor({ parallel: 4, context: 32768 }, groups.slice(0, 2))).toBe(2)
    expect(lanesFor({}, groups)).toBe(1)                           // an older wegter-pc
  })

  it('shows the context LM Studio loaded the model with', async () => {
    const { api } = pcApi({ context: 32768, loaded: true })
    renderInbox(api)
    await screen.findByText('Thanksgiving plans')
    fireEvent.click(screen.getByRole('button', { name: /Sort 23 new/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Sort on wegter-pc' }))
    expect(await screen.findByText(/loaded with 32,768 tokens of context/)).toBeInTheDocument()
  })

  it('goes one group at a time when the context only fits one, and says how to fix it', async () => {
    const { api, seen } = pcApi({ context: 2048, loaded: true })
    renderInbox(api)
    await sortOnPc()
    await screen.findByText(REVIEW, {}, { timeout: 4000 })
    expect(seen.most).toBe(1)
    expect(seen.calls).toBe(3)
    expect(screen.getByRole('note')).toHaveTextContent('2,048 tokens of context, room for 1 group of 8 at a time. In LM Studio, reload the model with a context length of 32768.')
  })

  it('drops to one group at a time and finishes when the groups overrun the context together', async () => {
    const { api, seen } = pcApi({ context: 32768, loaded: true }, async (part, signal, n, real) => {
      if (n <= 3) throw contextFull()   // the three sent together: LM Studio stops them all
      return real(part, signal)
    })
    const apply = vi.spyOn(api, 'applySorted')
    renderInbox(api)
    await sortOnPc()
    await screen.findByText(REVIEW, {}, { timeout: 6000 })
    expect(seen.most).toBe(3)                                       // tried them together first
    const sent = apply.mock.calls[0][0].actions.map((a) => a.id)
    expect(sent).toHaveLength(23)                                   // every email, once
    expect(new Set(sent).size).toBe(23)
    expect(sent[0]).toMatch(/-0$/)                                  // still in export order
    expect(screen.getByRole('note')).toHaveTextContent('this sort finished one group at a time')
  })

  it('stops with LM Studio’s message when one group alone is too big for the context', async () => {
    const tooBig = Object.assign(new Error('One group of emails is longer than the context LM Studio loaded the model with (4,096 tokens).'),
      { status: 424, body: { code: 'context_small' } })
    const { api, seen } = pcApi({ parallel: 1, context: 4096, loaded: true }, async () => { throw tooBig })
    const apply = vi.spyOn(api, 'applySorted')
    renderInbox(api)
    await sortOnPc()
    expect(await screen.findByRole('alert')).toHaveTextContent('(4,096 tokens)')
    expect(seen.calls).toBe(1)
    expect(apply).not.toHaveBeenCalled()
  })

  it('tries once more after LM Studio fails inside, as it does while loading the model', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let failed = 0
      const { api, seen } = pcApi({ parallel: 1 }, async (part, signal, n, real) => {
        if (failed++ === 0) throw Object.assign(new Error('LM Studio failed inside (HTTP 500).'), { status: 424, body: { code: 'lmstudio_failed' } })
        return real(part, signal)
      })
      renderInbox(api)
      await sortOnPc()
      await vi.advanceTimersByTimeAsync(6000)
      await screen.findByText(REVIEW, {}, { timeout: 4000 })
      expect(seen.calls).toBe(4)   // 3 groups, one of them twice
    } finally {
      vi.useRealTimers()
    }
  })
})
