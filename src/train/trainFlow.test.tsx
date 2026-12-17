// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'
import { NO_RESTRICTIONS } from '../profile/restrictions.ts'
import { NO_TREATS } from '../plan/treats.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

const profile: Profile = {
  units: 'imperial',
  age: 19,
  sex: 'male',
  heightCm: 178,
  weightKg: 82,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'loseFat',
  paceKgPerWeek: 0.45,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.useFakeTimers({ toFake: ['Date'] })
  // Sunday, November 8, 2026, at noon on campus.
  vi.setSystemTime(new Date('2026-11-08T18:00:00Z'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function openTrain() {
  fireEvent.click(screen.getByRole('button', { name: 'Train' }))
}

describe('the training plan', () => {
  it('suggests Upper / Lower for 4 days and lays out the week', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    expect(screen.getByText('Best for 4 days')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))

    const week = screen.getByRole('list', { name: 'This week' })
    expect(within(week).getByLabelText('Mon: Upper A')).toBeTruthy()
    expect(within(week).getByLabelText('Fri: Lower B')).toBeTruthy()
    expect(within(week).getByLabelText('Sun: rest, today')).toBeTruthy()
    const upperA = screen.getByRole('region', { name: 'Upper A' })
    expect(within(upperA).getByText('Bench press')).toBeTruthy()
    expect(within(upperA).getAllByText('4 × 5–8').length).toBeGreaterThan(0)
    expect(JSON.parse(localStorage.getItem('training-plan-v1')!).name).toBe('Upper / Lower')
  })

  it('lets the student add their own exercise and training day, kept after a reload', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Push / Pull / Legs' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit plan' }))

    const push = screen.getByRole('region', { name: 'Push' })
    fireEvent.click(within(push).getByRole('button', { name: 'Add an exercise to Push' }))
    fireEvent.change(within(push).getByLabelText('Name'), { target: { value: 'Cable kickback' } })
    fireEvent.change(within(push).getByLabelText('Main muscle'), { target: { value: 'triceps' } })
    fireEvent.click(within(push).getByRole('button', { name: 'Add my exercise' }))
    expect(within(push).getByText('Cable kickback')).toBeTruthy()

    // Saturday becomes a training day, then Friday is taken off.
    fireEvent.click(screen.getByRole('button', { name: 'Sat: train' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fri: train' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    cleanup()
    render(<App />)
    openTrain()
    expect(
      within(screen.getByRole('region', { name: 'Push' })).getByText('Cable kickback'),
    ).toBeTruthy()
    const week = screen.getByRole('list', { name: 'This week' })
    expect(within(week).getByLabelText('Sat: Legs')).toBeTruthy()
    expect(within(week).getByLabelText('Fri: rest')).toBeTruthy()
  })

  it('asks before replacing the plan, and starts over only on yes', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Full Body' }))
    fireEvent.click(screen.getByRole('button', { name: 'Choose a different plan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep this plan' }))
    expect(screen.getByRole('heading', { name: 'Full Body' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Choose a different plan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, choose a new plan' }))
    expect(screen.getByRole('heading', { name: 'Your training plan' })).toBeTruthy()
    expect(localStorage.getItem('training-plan-v1')).toBeNull()
  })

  it('starts each set from last time’s weight, grayed, and keeps or changes it', () => {
    localStorage.setItem('profile-v1', JSON.stringify(profile))
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))

    // A starting weight for bench, typed in the plan.
    fireEvent.click(screen.getByRole('button', { name: 'Edit plan' }))
    const start = screen.getByLabelText('Bench press starting weight in lb')
    fireEvent.change(start, { target: { value: '135' } })
    fireEvent.blur(start)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getAllByText('4 × 5–8 · 135 lb').length).toBe(1)

    // Sunday is a rest day, but a workout can start anyway.
    expect(screen.getByText(/Rest day in your plan\. Next up: Upper A/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start Upper A' }))
    const bench = screen.getByRole('region', { name: 'Bench press' })
    const weight = (set: number) =>
      within(bench).getByLabelText(`Bench press set ${set} weight`) as HTMLInputElement
    expect(weight(1).value).toBe('')
    expect(weight(1).placeholder).toBe('135')

    // Set 1 as is, set 2 five pounds up, set 3 typed lower.
    fireEvent.click(within(bench).getByRole('button', { name: 'Bench press set 1 done' }))
    expect(screen.getByRole('timer').textContent).toMatch(/Rest 2:30/)
    fireEvent.click(within(bench).getByRole('button', { name: 'Bench press set 2: 5 lb more' }))
    fireEvent.change(within(bench).getByLabelText('Bench press set 2 reps'), {
      target: { value: '7' },
    })
    fireEvent.blur(within(bench).getByLabelText('Bench press set 2 reps'))
    fireEvent.click(within(bench).getByRole('button', { name: 'Bench press set 2 done' }))
    fireEvent.change(weight(3), { target: { value: '125' } })
    fireEvent.blur(weight(3))
    fireEvent.click(within(bench).getByRole('button', { name: 'Bench press set 3 done' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const saved = screen.getByRole('status', { name: 'Workout saved' })
    expect(within(saved).getByText(/3 sets · 2,530 lb moved/)).toBeTruthy()
    expect(within(saved).getByText(/calories burned, logged on Today/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('workouts-v1')!)[0].activity).toBe('lifting')
    expect(screen.getByLabelText('Sun: rest, done, today')).toBeTruthy()

    // The next Upper A starts from those numbers.
    fireEvent.change(screen.getByLabelText('Day to do'), { target: { value: 'upper-a' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start Upper A' }))
    const benchAgain = screen.getByRole('region', { name: 'Bench press' })
    const placeholders = [1, 2, 3].map(
      (set) =>
        (within(benchAgain).getByLabelText(`Bench press set ${set} weight`) as HTMLInputElement)
          .placeholder,
    )
    expect(placeholders).toEqual(['135', '140', '125'])
    expect(within(benchAgain).getByText('Last time: 135×5, 140×7, 125×7 lb')).toBeTruthy()
  })

  it('will not save a workout with no sets, and discards only on yes', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Full Body' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start Full Body A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Check off at least one set/)
    // The workout survives a reload.
    cleanup()
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Discard workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, discard' }))
    expect(screen.getByRole('button', { name: 'Start Full Body A' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('training-sessions-v1')!)).toEqual([])
  })

  it('flags exercises that load a sore shoulder and swaps them in one tap', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))
    fireEvent.click(screen.getByRole('button', { name: 'Shoulder' }))

    const changes = screen.getByRole('list', { name: 'Exercises to change' })
    const bench = within(changes)
      .getAllByRole('listitem')
      .find((item) => item.textContent?.includes('Upper A: Bench press'))!
    fireEvent.click(within(bench).getByRole('button', { name: 'Swap for Machine chest press' }))
    const upperA = screen.getByRole('region', { name: 'Upper A' })
    expect(within(upperA).getByText('Machine chest press')).toBeTruthy()
    expect(within(upperA).queryByText('Bench press')).toBeNull()
    expect(
      within(screen.getByRole('list', { name: 'Exercises to change' })).queryByText(
        /Upper A: Bench press/,
      ),
    ).toBeNull()
  })

  it('swaps an exercise in the plan from the edit view', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Push / Pull / Legs' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit plan' }))
    const legs = screen.getByRole('region', { name: 'Legs' })
    fireEvent.click(within(legs).getByRole('button', { name: 'Swap Back squat' }))
    const swaps = within(legs).getByRole('list', { name: 'Swaps for Back squat' })
    fireEvent.click(within(swaps).getByRole('button', { name: /Hack squat/ }))
    expect(within(legs).getByText('Hack squat')).toBeTruthy()
    expect(within(legs).queryByText('Back squat')).toBeNull()
  })
  it('builds a plan for a dumbbell gym from the start', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Dumbbells only' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))
    const lowerA = screen.getByRole('region', { name: 'Lower A' })
    expect(within(lowerA).getByText('Reverse Nordic')).toBeTruthy()
    expect(within(lowerA).queryByText('Leg extension')).toBeNull()
    expect(screen.getByText('✓ Everything in your plan works at your gym.')).toBeTruthy()
    expect(screen.getByText('✓ Every part of every muscle gets direct work.')).toBeTruthy()

    // Choosing another plan keeps the gym.
    fireEvent.click(screen.getByRole('button', { name: 'Choose a different plan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, choose a new plan' }))
    expect(
      screen.getByRole('button', { name: 'Dumbbells only' }).getAttribute('aria-pressed'),
    ).toBe('true')
  })

  it('swaps every exercise the gym cannot do in one tap', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))
    fireEvent.click(screen.getByRole('button', { name: 'Weight machines' }))
    expect(
      screen.getByText(/exercises in your plan need something your gym doesn’t have/),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /exercises for the closest match/ }))
    expect(screen.getByText(/Changed \d+ for your gym/).parentElement!.textContent).toContain(
      'Lower A: Leg extension → Reverse Nordic',
    )
    const lowerA = screen.getByRole('region', { name: 'Lower A' })
    expect(within(lowerA).getByText('Reverse Nordic')).toBeTruthy()
    expect(within(lowerA).queryByText('Seated leg curl')).toBeNull()
    expect(screen.queryByRole('list', { name: 'Exercises your gym can’t do' })).toBeNull()

    // Back to a full gym: the originals come back in one tap.
    fireEvent.click(screen.getByRole('button', { name: 'Weight machines' }))
    fireEvent.click(screen.getByRole('button', { name: 'Switch back to the original exercises' }))
    expect(
      within(screen.getByRole('region', { name: 'Lower A' })).getByText('Leg extension'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Rebuild/ })).toBeNull()
  })

  it('marks a missing machine mid-workout and fixes the plan too', () => {
    render(<App />)
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Upper / Lower' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start Upper A' }))
    const pulldown = screen.getByRole('region', { name: 'Lat pulldown' })
    fireEvent.click(within(pulldown).getByRole('button', { name: 'Swap for today' }))
    fireEvent.click(
      within(pulldown).getByRole('checkbox', { name: /My gym doesn’t have Lat pulldown/ }),
    )
    fireEvent.click(within(pulldown).getByRole('button', { name: /Pull-up/ }))
    expect(screen.getByRole('region', { name: 'Pull-up' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Discard workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, discard' }))
    const upperA = screen.getByRole('region', { name: 'Upper A' })
    expect(within(upperA).queryByText('Lat pulldown')).toBeNull()
    expect(screen.getByText('Not at your gym: Lat pulldown')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'My gym has Lat pulldown after all' }))
    expect(screen.queryByText('Not at your gym: Lat pulldown')).toBeNull()
  })
})
