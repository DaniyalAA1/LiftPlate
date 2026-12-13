// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NO_LIKES } from '../likes/likesStorage.ts'
import type { HallDayMenu, MenuItem } from '../menuTypes.ts'
import { findTemplate, programFromTemplate } from '../train/programs.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { ClarkChat } from './ClarkChat.tsx'

function serverAnswers(status: number, body: object) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })))
}

function item(id: number, name: string, calories: number, protein: number): MenuItem {
  return {
    id,
    name,
    category: 'Entrees',
    servingSize: 'Piece',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 2,
      sugarGrams: 1,
      sodiumMilligrams: 300,
      totalFatGrams: 8,
      saturatedFatGrams: 2,
      carbGrams: 20,
    },
  }
}

const menu: HallDayMenu = {
  hall: 'ISR',
  date: '2026-12-07',
  gatheredAt: '2026-12-07T10:00:00.000Z',
  meals: [
    { name: 'Lunch', stations: [{ name: 'Grillworks', items: [item(1, 'Turkey Wrap', 400, 30)] }] },
    {
      name: 'Dinner',
      stations: [{ name: 'Fusion 48', items: [item(2, 'Baked Salmon', 300, 35)] }],
    },
  ],
  selfServeBars: [],
}

function renderChat(todaysMenu: HallDayMenu | null = null) {
  const template = findTemplate('upper-lower')
  if (!template) throw new Error('missing template')
  render(
    <ClarkChat
      profile={testProfile}
      program={programFromTemplate(template, [0, 1, 3, 4])}
      foodDay={{ menu: todaysMenu, likesData: NO_LIKES, foods: [], workouts: [] }}
    />,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Clark chat', () => {
  it('opens from the bubble, sends the question with the plan, and shows the reply', async () => {
    serverAnswers(200, {
      reply: 'On **Lower B**, swap in:\n- Goblet squat 3x8-12',
      provider: 'groq',
    })
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.change(screen.getByLabelText('Your question for Clark'), {
      target: { value: 'No leg press at my gym. What instead?' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(screen.getByText('No leg press at my gym. What instead?')).toBeTruthy()
    expect(await screen.findByText('Lower B', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByRole('listitem').textContent).toBe('Goblet squat 3x8-12')

    const [url, options] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('/api/clark')
    const sent = JSON.parse(String((options as RequestInit).body))
    expect(sent.turns).toEqual([{ role: 'student', text: 'No leg press at my gym. What instead?' }])
    expect(sent.student).toContain('Lower B: Leg press')
  })

  it("sends the meal a food question names, from today's menu", async () => {
    serverAnswers(200, { reply: 'Get the salmon.', provider: 'groq' })
    renderChat(menu)
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    expect(screen.getByRole('button', { name: /next meal/ })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Your question for Clark'), {
      target: { value: 'What should I eat for dinner?' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Get the salmon.')).toBeTruthy()

    const [, options] = vi.mocked(fetch).mock.calls[0]
    const student = JSON.parse(String((options as RequestInit).body)).student as string
    expect(student).toContain('Only Dinner is given below')
    expect(student).toContain('Baked Salmon')
    // Lunch's dishes are left out, so the question stays small and on topic.
    expect(student).not.toContain('Turkey Wrap')
  })

  it('tells a busy service apart from a used-up free limit', async () => {
    serverAnswers(503, { error: 'busy' })
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.click(screen.getByRole('button', { name: /first pull-up/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('busy right now')
  })

  it('shows italics and bold without stray stars, and leaves "3 * 8" alone', async () => {
    serverAnswers(200, {
      reply: '*(Log it in the Train tab.)* Do **3 * 8** reps.',
      provider: 'groq',
    })
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.click(screen.getByRole('button', { name: /first pull-up/ }))
    expect(await screen.findByText('(Log it in the Train tab.)', { selector: 'em' })).toBeTruthy()
    expect(screen.getByText('3 * 8', { selector: 'strong' })).toBeTruthy()
  })

  it('asks an example question with one tap', async () => {
    serverAnswers(200, { reply: 'Start with negatives.', provider: 'groq' })
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.click(screen.getByRole('button', { name: /first pull-up/ }))
    expect(await screen.findByText('Start with negatives.')).toBeTruthy()
  })

  it('says Clark is resting, never that it costs money, and can try again', async () => {
    serverAnswers(429, { error: 'resting' })
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.click(screen.getByRole('button', { name: /first pull-up/ }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Clark is resting')
    expect(alert.textContent).toContain('never costs money')

    serverAnswers(200, { reply: 'Back now!', provider: 'gemini' })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Back now!')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('explains when there is no signal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    renderChat()
    fireEvent.click(screen.getByRole('button', { name: 'Ask Clark, the helper' }))
    fireEvent.click(screen.getByRole('button', { name: /first pull-up/ }))
    expect((await screen.findByRole('alert')).textContent).toContain('Check your signal')
  })
})
