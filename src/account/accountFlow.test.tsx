// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type AuthListener = (event: string, session: unknown) => void

// A stand-in for Supabase: one student's record, and a way to play sign-in events.
const fake = vi.hoisted(() => ({
  record: null as unknown,
  uploads: [] as { data: unknown }[],
  listener: null as AuthListener | null,
  signOut: vi.fn(),
  signIn: vi.fn(),
}))

vi.mock('./supabaseClient.ts', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (listener: AuthListener) => {
        fake.listener = listener
        return { data: { subscription: { unsubscribe: () => undefined } } }
      },
      signInWithOAuth: fake.signIn,
      signOut: fake.signOut,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({ data: fake.record ? { data: fake.record } : null, error: null }),
        }),
      }),
      upsert: (row: { data: unknown }) => {
        fake.uploads.push(row)
        return Promise.resolve({ error: null })
      },
    }),
  },
}))

import App from '../App.tsx'

const session = { user: { id: 'student-1', email: 'daniyal@example.com' } }

function play(event: string, playedSession: unknown) {
  fake.listener?.(event, playedSession)
}

async function openApp(event: string, playedSession: unknown) {
  render(<App />)
  await waitFor(() => expect(fake.listener).not.toBeNull())
  play(event, playedSession)
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  fake.record = null
  fake.uploads = []
  fake.listener = null
  fake.signOut.mockReset()
  fake.signIn.mockReset().mockResolvedValue({ error: null })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('accounts', () => {
  it('lets a classmate in without an account, and remembers that choice', async () => {
    await openApp('INITIAL_SESSION', null)
    fireEvent.click(await screen.findByRole('button', { name: 'Continue without an account' }))
    expect(screen.getByRole('heading', { name: 'LiftPlate' })).toBeTruthy()
    expect(await screen.findByText(/Where do you usually eat/)).toBeTruthy()

    cleanup()
    await openApp('INITIAL_SESSION', null)
    expect(screen.queryByRole('button', { name: 'Continue without an account' })).toBeNull()
  })

  it('tells a guest on every other tab that nothing syncs, and leads to the sign-in', async () => {
    localStorage.setItem('account-guest-v1', '1')
    await openApp('INITIAL_SESSION', null)
    const note = (await screen.findByText(/^Not syncing/)).closest('p')!
    fireEvent.click(note.querySelector('button')!)
    expect(screen.queryByText(/^Not syncing/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy()
  })

  it('shows no such note to a signed-in student', async () => {
    await openApp('SIGNED_IN', session)
    await screen.findByText(/Signed in as/)
    expect(screen.queryByText(/^Not syncing/)).toBeNull()
  })

  it('starts Google sign-in from the welcome screen', async () => {
    await openApp('INITIAL_SESSION', null)
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in with Google' }))
    expect(fake.signIn).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }))
  })

  it('opens a signed-in student on their stored hall, on a new device', async () => {
    fake.record = { usualHallId: 'ike', likes: {}, foodLog: [] }
    await openApp('INITIAL_SESSION', session)
    expect(await screen.findByRole('button', { name: /Ikenberry/ })).toBeTruthy()
    expect(localStorage.getItem('usual-hall-v1')).toBe('ike')
  })

  it('stays signed in when reopened, without asking again', async () => {
    fake.record = { usualHallId: 'ike', likes: {}, foodLog: [] }
    await openApp('INITIAL_SESSION', session)
    await screen.findByRole('button', { name: /Ikenberry/ })

    cleanup()
    render(<App />)
    expect(screen.queryByText('Welcome')).toBeNull()
    expect(screen.getByRole('button', { name: /Ikenberry/ })).toBeTruthy()
  })

  it('keeps a saved copy when opened offline, and only a real sign-out clears it', async () => {
    localStorage.setItem('account-owner-v1', JSON.stringify({ id: 'student-1', email: 'a@b.c' }))
    localStorage.setItem('usual-hall-v1', 'isr')
    await openApp('INITIAL_SESSION', null)
    expect(screen.queryByText('Welcome')).toBeNull()
    expect(localStorage.getItem('usual-hall-v1')).toBe('isr')

    play('SIGNED_OUT', null)
    expect(await screen.findByText('Welcome')).toBeTruthy()
    expect(localStorage.getItem('usual-hall-v1')).toBeNull()
  })

  it('asks before moving data found on the device into the account', async () => {
    localStorage.setItem('usual-hall-v1', 'par')
    await openApp('SIGNED_IN', session)
    expect(await screen.findByText(/Use what's on this device/)).toBeTruthy()
    expect(fake.uploads).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: "Yes, it's mine" }))
    await waitFor(() => expect(fake.uploads).toHaveLength(1), { timeout: 2000 })
    expect(fake.uploads[0].data).toMatchObject({ usualHallId: 'par' })
  })

  it('removes data the student says is not theirs, and uploads nothing', async () => {
    localStorage.setItem('usual-hall-v1', 'par')
    await openApp('SIGNED_IN', session)
    fireEvent.click(await screen.findByRole('button', { name: 'No, start fresh' }))
    expect(await screen.findByText(/Where do you usually eat/)).toBeTruthy()
    expect(localStorage.getItem('usual-hall-v1')).toBeNull()
    expect(fake.uploads).toEqual([])
  })

  it('saves a change made while signed in to the account', async () => {
    await openApp('SIGNED_IN', session)
    fireEvent.click(await screen.findByRole('button', { name: /^ISR/ }))
    await waitFor(() => expect(fake.uploads).toHaveLength(1), { timeout: 2000 })
    expect(fake.uploads[0].data).toMatchObject({ usualHallId: 'isr' })
  })

  it('says the profile is saved to the account, not only this device, when signed in', async () => {
    await openApp('SIGNED_IN', session)
    fireEvent.click(await screen.findByRole('button', { name: /^ISR/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
    expect(screen.getByText(/^Saved to your account, and used to work out/)).toBeTruthy()
    expect(screen.queryByText(/^Saved only on this device/)).toBeNull()
  })
})
