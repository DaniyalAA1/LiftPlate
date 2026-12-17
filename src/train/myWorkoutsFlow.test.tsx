// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'

// The test browser has no photo database or image drawing, so photos are kept in a list.
const photos = vi.hoisted(() => new Map<string, string>())
vi.mock('./workoutPhotos.ts', () => ({
  loadWorkoutPhoto: async (id: string) => photos.get(id) ?? null,
  saveWorkoutPhoto: async (id: string, photo: string) => void photos.set(id, photo),
  deleteWorkoutPhoto: async (id: string) => void photos.delete(id),
  clearWorkoutPhotos: async () => photos.clear(),
  shrinkPhoto: async (file: File) => {
    if (!file.type.startsWith('image/')) throw new Error('Not a photo')
    return 'data:image/jpeg;base64,AAAA'
  },
}))

beforeEach(() => {
  localStorage.setItem('usual-hall-v1', 'isr')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  photos.clear()
  vi.unstubAllGlobals()
})

function openTrain() {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Train' }))
}

function buildArmDay() {
  fireEvent.click(screen.getByRole('button', { name: 'New workout' }))
  fireEvent.change(screen.getByLabelText('Workout name'), { target: { value: 'Arm day' } })
  fireEvent.click(screen.getByRole('button', { name: 'Create and add exercises' }))
  const editor = screen.getByRole('region', { name: 'Editing Arm day' })
  fireEvent.change(within(editor).getByLabelText('Search exercises for Arm day'), {
    target: { value: 'hammer' },
  })
  fireEvent.click(within(editor).getByRole('button', { name: 'Add Hammer curl' }))
  fireEvent.click(within(editor).getByRole('button', { name: 'Done' }))
}

/** The Start button in My workouts; Today’s workout at the top has one too. */
function startButton(name: string) {
  const mine = screen.getByRole('region', { name: 'My workouts' })
  return within(mine).getByRole('button', { name: `Start ${name}` })
}

function logFirstSet(weight: string, reps: string) {
  for (const [field, value] of [
    ['weight', weight],
    ['reps', reps],
  ]) {
    const input = screen.getByLabelText(`Hammer curl set 1 ${field}`)
    fireEvent.change(input, { target: { value } })
    fireEvent.blur(input)
  }
  fireEvent.click(screen.getByRole('button', { name: 'Hammer curl set 1 done' }))
}

describe('a workout the student builds', () => {
  it('is logged, reused with past and heaviest weights, and leaves the plan alone', () => {
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'Use Full Body' }))
    const planBefore = localStorage.getItem('training-plan-v1')
    buildArmDay()
    expect(screen.getByText('Saved Arm day. Start it whenever you like.')).toBeTruthy()

    fireEvent.click(startButton('Arm day'))
    expect(screen.getByText('no weight logged yet')).toBeTruthy()
    logFirstSet('40', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    expect(screen.getByRole('heading', { name: 'Arm day done!' })).toBeTruthy()

    // Closed and opened again, it starts from last time.
    cleanup()
    openTrain()
    fireEvent.click(startButton('Arm day'))
    const curl = screen.getByRole('region', { name: 'Hammer curl' })
    expect(within(curl).getByText('Last time 40 lb × 10')).toBeTruthy()
    expect(within(curl).getByText('40 lb × 10')).toBeTruthy()
    expect(
      (within(curl).getByLabelText('Hammer curl set 1 weight') as HTMLInputElement).placeholder,
    ).toBe('40')
    logFirstSet('45', '8')
    expect(within(curl).getByText(/New heaviest: 45 lb × 8/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))

    expect(screen.getAllByRole('button', { name: /^Arm day/ })).toHaveLength(2)
    expect(localStorage.getItem('training-plan-v1')).toBe(planBefore)
    expect(screen.getByRole('button', { name: 'Start Full Body A' })).toBeTruthy()
  })

  it('shows the heaviest weight as well as last time when last time was lighter', () => {
    openTrain()
    buildArmDay()
    for (const [weight, reps] of [
      ['45', '8'],
      ['40', '10'],
    ]) {
      fireEvent.click(startButton('Arm day'))
      logFirstSet(weight, reps)
      expect(screen.queryByText(/New heaviest/)).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
      fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    }

    fireEvent.click(startButton('Arm day'))
    const curl = screen.getByRole('region', { name: 'Hammer curl' })
    expect(within(curl).getByText('Last time 40 lb × 10')).toBeTruthy()
    expect(within(curl).getByText('45 lb × 8').parentElement?.textContent).toBe(
      'Heaviest: 45 lb × 8',
    )

    // It says last time dropped, allows for form, and changes nothing until asked.
    const weight = within(curl).getByLabelText('Hammer curl set 1 weight') as HTMLInputElement
    const note = within(curl).getByRole('note')
    expect(note.textContent).toMatch(/Last time was lighter: 40 lb × 10. Before, you did 45 lb × 8/)
    expect(note.textContent).toMatch(/form/)
    expect(weight.value).toBe('')
    expect(weight.placeholder).toBe('40')
    fireEvent.click(within(note).getByRole('button', { name: 'Use the heavier weights' }))
    expect(weight.value).toBe('45')
    expect(within(note).getByRole('status').textContent).toMatch(/filled in/)
  })

  it('gives a goal each workout, and adds weight only after two at the top of the range', () => {
    openTrain()
    expect(screen.getByText('How to progress')).toBeTruthy()
    buildArmDay()
    const start = () => fireEvent.click(startButton('Arm day'))
    const goal = () => screen.getByRole('note', { name: 'Today’s goal' })
    const doAllSets = (weight: string, reps: string) => {
      logFirstSet(weight, reps)
      for (const set of [2, 3]) {
        fireEvent.change(screen.getByLabelText(`Hammer curl set ${set} weight`), {
          target: { value: weight },
        })
        fireEvent.change(screen.getByLabelText(`Hammer curl set ${set} reps`), {
          target: { value: reps },
        })
        fireEvent.click(screen.getByRole('button', { name: `Hammer curl set ${set} done` }))
      }
      fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
      fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    }

    start()
    expect(screen.queryByRole('note')).toBeNull()
    doAllSets('125', '9')
    for (let workout = 2; workout <= 3; workout++) {
      start()
      expect(goal().textContent).toMatch(/1 more rep than last time/)
      doAllSets('125', '9')
    }
    start()
    expect(goal().textContent).toMatch(/same numbers 3 workouts in a row. Stay at 125 lb/)
    doAllSets('125', '12')
    start()
    expect(goal().textContent).toMatch(/12 reps on every set at 125 lb again/)
    expect(within(goal()).queryByRole('button')).toBeNull()
    doAllSets('125', '12')

    start()
    const weight = screen.getByLabelText('Hammer curl set 1 weight') as HTMLInputElement
    expect(weight.value).toBe('')
    fireEvent.click(within(goal()).getByRole('button', { name: 'Use 130 lb' }))
    expect(weight.value).toBe('130')
    doAllSets('130', '7')
    start()
    expect(goal().textContent).toMatch(/build back up to 8 reps/)
    doAllSets('115', '9')

    // After a lighter workout, the lighter note is the only advice.
    start()
    expect(screen.getByRole('note').textContent).toMatch(/Last time was lighter/)
    fireEvent.click(screen.getByRole('button', { name: 'I’m lighter on purpose' }))
    expect(screen.getByRole('note').textContent).toMatch(/Got it/)
    // Eight workouts played through the whole app: about 13 s alone, and past the usual 15 s
    // limit when every test file runs at once.
  }, 40_000)

  it('keeps the lighter note until the student says it is on purpose', () => {
    openTrain()
    buildArmDay()
    const doWorkout = (weight: string) => {
      fireEvent.click(startButton('Arm day'))
      logFirstSet(weight, '9')
      fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
      fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    }
    for (const weight of ['125', '115', '115', '115', '115']) doWorkout(weight)

    fireEvent.click(startButton('Arm day'))
    expect(screen.getByRole('note').textContent).toMatch(/Before, you did 125 lb × 9/)
    fireEvent.click(screen.getByRole('button', { name: 'I’m lighter on purpose' }))
    expect(screen.getByRole('status').textContent).toMatch(/Got it/)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.click(screen.getByRole('button', { name: 'I’m lighter on purpose' }))

    // The answer is kept when the app closes in the middle of the workout.
    cleanup()
    openTrain()
    expect(screen.getByRole('status').textContent).toMatch(/Got it/)
    logFirstSet('115', '9')
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))

    fireEvent.click(startButton('Arm day'))
    expect(screen.queryByText(/Last time was lighter/)).toBeNull()
    expect(screen.getByRole('note', { name: 'Today’s goal' })).toBeTruthy()
    expect(screen.getByText('125 lb × 9')).toBeTruthy()
  })

  it('saves a weight and reps typed right before ✓, without leaving the box first', () => {
    openTrain()
    buildArmDay()
    fireEvent.click(startButton('Arm day'))
    const weight = screen.getByLabelText('Hammer curl set 1 weight') as HTMLInputElement
    // Typed one key at a time: the box must not be replaced or rewritten partway.
    for (const value of ['3', '32', '32.', '32.2', '32.25'])
      fireEvent.change(weight, { target: { value } })
    expect(screen.getByLabelText('Hammer curl set 1 weight')).toBe(weight)
    expect(weight.value).toBe('32.25')
    fireEvent.change(screen.getByLabelText('Hammer curl set 1 reps'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hammer curl set 1 done' }))

    const saved = JSON.parse(localStorage.getItem('training-sessions-v1')!)
    expect(saved[0].exercises[0].sets[0]).toEqual({ weight: 32.25, reps: 9, done: true })
    // The − and + buttons still change what the box shows.
    fireEvent.click(screen.getByRole('button', { name: 'Hammer curl set 1: 5 lb more' }))
    expect(weight.value).toBe('37.25')
  })

  it('works without a training plan and shows how to do each exercise', () => {
    openTrain()
    buildArmDay()
    fireEvent.click(startButton('Arm day'))
    fireEvent.click(screen.getByRole('button', { name: 'How to do Hammer curl' }))
    expect(screen.getByRole('img', { name: /Hammer curl: the move/ })).toBeTruthy()
    expect(screen.getByText(/palms facing each other/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show the two positions' }))
    expect(screen.getByRole('figure', { name: 'Hammer curl: position 2' })).toBeTruthy()

    // A swap here offers nothing that would change the plan.
    fireEvent.click(screen.getByRole('button', { name: 'Swap for today' }))
    expect(screen.getByRole('list', { name: 'Swaps for Hammer curl' })).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /My gym doesn’t have/ })).toBeNull()
  })

  it('asks for a name, and deletes a workout only on yes', () => {
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'New workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create and add exercises' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Give your workout a name/)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    buildArmDay()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Arm day' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete this workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('region', { name: 'Editing Arm day' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete this workout' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete it' }))
    expect(screen.queryByRole('button', { name: 'Start Arm day' })).toBeNull()
  })

  it('keeps a photo with the workout, and explains a file it cannot open', async () => {
    openTrain()
    buildArmDay()
    fireEvent.click(startButton('Arm day'))
    logFirstSet('40', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    const choose = await screen.findByLabelText('Choose a photo')
    fireEvent.change(choose, {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    })
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be opened/)
    fireEvent.change(await screen.findByLabelText(/Take a photo/), {
      target: { files: [new File(['x'], 'gym.jpg', { type: 'image/jpeg' })] },
    })
    expect(await screen.findByRole('img', { name: 'From Arm day' })).toBeTruthy()

    cleanup()
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: /^Arm day/ }))
    expect(await screen.findByRole('img', { name: 'From Arm day' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete it' }))
    expect(await screen.findByText(/never uploaded/)).toBeTruthy()
    expect(photos.size).toBe(0)
  })
})

describe('the exercise library', () => {
  it('finds a forearm exercise done with a kettlebell, shows how to do it, and logs it', () => {
    openTrain()
    fireEvent.click(screen.getByRole('button', { name: 'New workout' }))
    fireEvent.change(screen.getByLabelText('Workout name'), { target: { value: 'Grip day' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create and add exercises' }))
    const editor = screen.getByRole('region', { name: 'Editing Grip day' })
    fireEvent.change(within(editor).getByLabelText('Muscle'), { target: { value: 'forearms' } })
    expect(within(editor).getByRole('button', { name: 'Add Dumbbell wrist curl' })).toBeTruthy()
    fireEvent.change(within(editor).getByLabelText('Equipment'), {
      target: { value: 'kettlebell' },
    })
    const results = within(editor).getByRole('list', { name: 'Matching exercises' })
    expect(within(results).getAllByRole('listitem').length).toBe(2)

    fireEvent.click(
      within(editor).getByRole('button', { name: 'How to do Kettlebell farmer’s carry' }),
    )
    expect(within(editor).getByText(/similar movement: Deadlift/)).toBeTruthy()
    expect(within(editor).getByText(/Walk with short, steady steps/)).toBeTruthy()

    fireEvent.click(within(editor).getByRole('button', { name: 'Add Kettlebell farmer’s carry' }))
    expect(within(editor).getByText('Added Kettlebell farmer’s carry to Grip day.')).toBeTruthy()
    fireEvent.click(within(editor).getByRole('button', { name: 'Done' }))

    fireEvent.click(startButton('Grip day'))
    const reps = screen.getByLabelText('Kettlebell farmer’s carry set 1 reps')
    fireEvent.change(reps, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kettlebell farmer’s carry set 1 done' }))
    expect(
      screen.getByRole('button', { name: 'Kettlebell farmer’s carry set 1 done' }),
    ).toBeTruthy()
  })
})

describe('a workout’s page', () => {
  it('opens from its name with Start, a progress graph, and its exercises', () => {
    openTrain()
    buildArmDay()
    fireEvent.click(startButton('Arm day'))
    logFirstSet('30', '10')
    fireEvent.click(screen.getByRole('button', { name: 'Finish workout' }))

    fireEvent.click(screen.getByRole('button', { name: 'Open Arm day' }))
    const page = screen.getByRole('region', { name: 'Arm day' })
    expect(within(page).getByText(/1 workout logged/)).toBeTruthy()
    expect(within(page).getByRole('img', { name: 'Volume each time you did Arm day' })).toBeTruthy()
    expect(within(page).getByText('300 lb')).toBeTruthy()
    fireEvent.click(within(page).getByRole('button', { name: 'Reps' }))
    expect(within(page).getByText('10 reps')).toBeTruthy()
    fireEvent.click(within(page).getByRole('button', { name: 'Show as a list' }))
    expect(within(page).getByRole('table')).toBeTruthy()
    expect(within(page).getByText(/3 × 8–12 · rest 1:30/)).toBeTruthy()

    fireEvent.click(within(page).getByRole('button', { name: 'Start Arm day' }))
    expect(screen.getByLabelText('Hammer curl set 1 reps')).toBeTruthy()
  })

  it('goes back to Train and shows a note before the first workout', () => {
    openTrain()
    buildArmDay()
    fireEvent.click(screen.getByRole('button', { name: 'Open Arm day' }))
    expect(screen.getByText(/Finish Arm day once and each workout will show here/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← Back to Train' }))
    expect(screen.getByRole('region', { name: 'My workouts' })).toBeTruthy()
  })
})
