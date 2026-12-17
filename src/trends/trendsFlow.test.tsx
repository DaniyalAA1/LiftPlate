// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import type { Profile } from '../profile/profileTypes.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { addDays } from '../tracker/weekReport.ts'

const TODAY = '2026-12-17'

function saveProfile(saved: Profile) {
  localStorage.setItem('profile-v1', JSON.stringify(saved))
}

function savedProfile(): Profile {
  return JSON.parse(localStorage.getItem('profile-v1')!) as Profile
}

/** Three weeks of daily weigh-ins changing kgPerWeek, ending today. */
function saveWeighIns(kgPerWeek: number) {
  const weighIns = Array.from({ length: 21 }, (_, index) => ({
    date: addDays(TODAY, index - 20),
    kg: 84 + (kgPerWeek / 7) * index,
  }))
  localStorage.setItem('weight-log-v1', JSON.stringify(weighIns))
}

function openTrends() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Trends' }))
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.useFakeTimers({ toFake: ['Date'] })
  // Noon on campus.
  vi.setSystemTime(new Date(`${TODAY}T18:00:00Z`))
  // No menu: the Trends tab doesn't need one.
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the Trends tab', () => {
  it('logs a weight in pounds, and the profile weight follows the trend', () => {
    saveProfile(testProfile)
    openTrends()
    const card = screen.getByRole('region', { name: 'Log your weight' })
    fireEvent.change(within(card).getByLabelText('Weight (lb)'), { target: { value: '180' } })
    fireEvent.change(within(card).getByLabelText('Time'), { target: { value: '07:42' } })
    fireEvent.click(within(card).getByLabelText('Before eating or drinking, after the bathroom'))
    fireEvent.click(within(card).getByRole('button', { name: 'Save weight' }))

    expect(within(card).getByRole('status').textContent).toBe(
      'Saved 180.0 lb for today, 7:42 am, empty stomach. Your trend weight is 180.0 lb, and your profile now uses it for your targets.',
    )
    // Ticked again for each weigh-in.
    expect(
      (
        within(card).getByLabelText(
          'Before eating or drinking, after the bathroom',
        ) as HTMLInputElement
      ).checked,
    ).toBe(false)
    expect(savedProfile().weightKg).toBeCloseTo(81.65, 2)
    expect(JSON.parse(localStorage.getItem('weight-log-v1')!)).toHaveLength(1)
    // One weigh-in is not enough to judge.
    const verdict = screen.getByRole('region', { name: 'Is your eating on track?' })
    expect(verdict.textContent).toMatch(/3 more weigh-ins and 10 more days to go/)
    expect(screen.getByRole('img', { name: /Your weight from/ })).toBeTruthy()
  })

  it('shows a weigh-in after eating but keeps it out of the trend and the profile', () => {
    saveProfile(testProfile)
    localStorage.setItem(
      'weight-log-v1',
      JSON.stringify([{ date: '2026-12-16', kg: 82, time: '07:30', emptyStomach: true }]),
    )
    openTrends()
    const card = screen.getByRole('region', { name: 'Log your weight' })
    fireEvent.change(within(card).getByLabelText('Weight (lb)'), { target: { value: '185' } })
    fireEvent.change(within(card).getByLabelText('Time'), { target: { value: '19:15' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save weight' }))

    expect(within(card).getByRole('status').textContent).toBe(
      'Saved 185.0 lb for today, 7:15 pm, after eating or drinking. It shows on the graph but stays out of your trend.',
    )
    expect(savedProfile().weightKg).toBe(testProfile.weightKg)
    fireEvent.click(screen.getByRole('button', { name: /Show as a list, to fix or remove/ }))
    const today = screen.getByRole('row', { name: /Thu, Dec 17/ })
    expect(today.textContent).toMatch(/7:15 pm, after eating or drinking/)
    expect(today.textContent).toMatch(/Left out/)
  })

  it('refuses a weight out of range and says the range in the units shown', () => {
    saveProfile(testProfile)
    openTrends()
    const card = screen.getByRole('region', { name: 'Log your weight' })
    fireEvent.change(within(card).getByLabelText('Weight (lb)'), { target: { value: '18' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Save weight' }))
    expect(within(card).getByRole('alert').textContent).toMatch(/pounds, from 67 to 705 lb/)
    expect(localStorage.getItem('weight-log-v1')).toBeNull()
  })

  it('switches to kilograms and keeps that in the profile', () => {
    saveProfile(testProfile)
    openTrends()
    fireEvent.click(screen.getByRole('button', { name: 'Kilograms (kg)' }))
    expect(screen.getByLabelText('Weight (kg)')).toBeTruthy()
    expect(savedProfile().units).toBe('metric')
  })

  it('tells a recomp losing a pound a week, its pace, that it is on track', () => {
    saveProfile({ ...testProfile, bodyGoal: 'recomp' })
    saveWeighIns(-0.45)
    openTrends()

    const verdict = screen.getByRole('region', { name: 'Is your eating on track?' })
    expect(verdict.textContent).toMatch(/On track\./)
    expect(verdict.textContent).toMatch(/changing −1\.0 lb a week\. Your goal is −1\.0 lb a week\./)
    expect(verdict.textContent).toMatch(/Keep eating as planned\./)
    expect(verdict.textContent).not.toMatch(/Your daily target/)
  })

  it('tells a recomp losing two pounds a week that it may be eating too little', () => {
    saveProfile({ ...testProfile, bodyGoal: 'recomp' })
    saveWeighIns(-0.9)
    openTrends()

    const verdict = screen.getByRole('region', { name: 'Is your eating on track?' })
    expect(verdict.textContent).toMatch(/You may be eating too little\./)
    expect(verdict.textContent).toMatch(/Try about 500 more calories a day/)
  })

  it('offers a maintenance from the weight trend when eating to target misses the goal', () => {
    saveProfile({ ...testProfile, bodyGoal: 'maintain', paceKgPerWeek: 0 })
    saveWeighIns(-0.45)
    openTrends()

    const verdict = screen.getByRole('region', { name: 'Is your eating on track?' })
    expect(verdict.textContent).toMatch(/your maintenance looks like about 3,350 calories/)
    fireEvent.click(within(verdict).getByRole('button', { name: 'Use 3,350 as my maintenance' }))
    expect(within(verdict).getByRole('status').textContent).toMatch(
      /Saved\. Your maintenance is now 3,350 calories/,
    )
    expect(savedProfile().ownMaintenance).toEqual({ calories: 3350, source: 'weightTracking' })
  })
})
