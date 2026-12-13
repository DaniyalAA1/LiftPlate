import { useEffect, useState } from 'react'
import { campusClock } from './menuDisplay.ts'

const TICK_MILLISECONDS = 30 * 1000

/**
 * The time on campus as minutes after midnight, kept current while the screen is open,
 * so "25 min left" counts down and plates near closing stay realistic.
 */
export function useCampusMinutes(initial: number): number {
  const [minutes, setMinutes] = useState(initial)
  useEffect(() => {
    const timer = setInterval(() => setMinutes(campusClock(new Date()).minutes), TICK_MILLISECONDS)
    return () => clearInterval(timer)
  }, [])
  return minutes
}
