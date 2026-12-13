// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Buddy } from './Buddy.tsx'
import { burstAt } from './confetti.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Buddy', () => {
  it('says something when tapped, and something different the next time', () => {
    const { container } = render(<Buddy kind="burger" />)
    expect(screen.queryByText('Protein time!')).toBeNull()

    fireEvent.click(container.querySelector('.buddy')!)
    expect(screen.getByText('Protein time!')).toBeTruthy()

    fireEvent.click(container.querySelector('.buddy')!)
    expect(screen.getByText('Grill on!')).toBeTruthy()
  })

  it('is hidden from screen readers, since it is only decoration', () => {
    const { container } = render(<Buddy kind="egg" />)
    expect(container.querySelector('.buddy')!.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('burstAt', () => {
  it('throws confetti from the pressed point and then cleans it up', () => {
    vi.useFakeTimers()
    burstAt(100, 200, () => 0.5)

    const burst = document.querySelector('.confetti') as HTMLElement
    expect(burst.style.left).toBe('100px')
    expect(burst.querySelectorAll('.confetti-piece')).toHaveLength(8)

    vi.advanceTimersByTime(1000)
    expect(document.querySelector('.confetti')).toBeNull()
  })
})
