import { useEffect, useState } from 'react'
import { campusClock } from './menuDisplay.ts'

const TICK_MILLISECONDS = 30 * 1000

/**
 * Today's date on campus, kept current. An app installed on a phone can stay open for
 * days, so a date read only when it opened would keep showing yesterday.
 */
export function useCampusDate(): string {
  const [date, setDate] = useState(() => campusClock(new Date()).date)
  useEffect(() => {
    const check = () => setDate(campusClock(new Date()).date)
    // Phones pause timers in the background, so also look when the app is back on screen.
    const timer = setInterval(check, TICK_MILLISECONDS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return date
}
