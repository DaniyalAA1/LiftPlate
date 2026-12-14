// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useCampusDate } from './useCampusDate.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// Regression: the installed app stays open for days, and Today kept showing the day it opened.
it('moves to the new day when the app comes back on screen', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-14T04:00:00Z'))
  const { result } = renderHook(() => useCampusDate())
  expect(result.current).toBe('2026-12-13')
  // The next morning, with the phone's timers paused overnight.
  vi.setSystemTime(new Date('2026-12-14T14:00:00Z'))
  act(() => document.dispatchEvent(new Event('visibilitychange')))
  expect(result.current).toBe('2026-12-14')
})

it('moves to the new day while the app is open at midnight on campus', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-14T05:59:50Z'))
  const { result } = renderHook(() => useCampusDate())
  expect(result.current).toBe('2026-12-13')
  act(() => vi.advanceTimersByTime(60_000))
  expect(result.current).toBe('2026-12-14')
})
