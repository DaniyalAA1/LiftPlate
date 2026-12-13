// What the Menu says about time: how long the meal is served, how long the lines on
// each plate take, and a quick way to say a line was long so the estimates learn.

import { useLikes } from '../likes/likesContext.ts'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { LineEstimate } from './lineTimes.ts'
import { formatClock, type MealTiming } from './mealTiming.ts'
import { NOT_FROM_MENU } from './ownPlate.ts'

/** When time is this short, the note says plates were picked to fit it. */
export const SHORT_ON_TIME_MINUTES = 45

/** "1 h 5 min" or "25 min". */
function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** One line on when this meal is served and how much time is left. */
export function MealTimingNote({ mealName, timing }: { mealName: string; timing: MealTiming }) {
  if (timing.status === 'unknown') return null
  const meal = mealName.toLowerCase()
  if (timing.status === 'before') {
    return (
      <p className="hint timing-note">
        {mealName} starts at {formatClock(timing.opensAt)} (in{' '}
        {formatDuration(timing.minutesUntilOpen)}), with food until {formatClock(timing.endsAt)}.
      </p>
    )
  }
  if (timing.status === 'ended') {
    return (
      <p className="hint timing-note">
        {mealName} ended at {formatClock(timing.endsAt)}. You can still log what you ate.
      </p>
    )
  }
  const shortOnTime = timing.minutesLeft <= SHORT_ON_TIME_MINUTES
  return (
    <p className={`timing-note${shortOnTime ? ' timing-note-short' : ' hint'}`} role="status">
      <strong>
        Food until {formatClock(timing.endsAt)}: {formatDuration(timing.minutesLeft)} left.
      </strong>{' '}
      {timing.clearOutAt !== null && `Everyone has to leave by ${formatClock(timing.clearOutAt)}. `}
      {shortOnTime && `These ${meal} plates only use stations whose lines fit in that time.`}
    </p>
  )
}

/** "Lines: about 32 min (Fusion 48 12, Grillworks 20)" under a plate. */
export function PlateLines({
  stations,
  estimateFor,
}: {
  stations: string[]
  estimateFor: (station: string) => LineEstimate
}) {
  const estimates = stations.map((station) => ({ station, ...estimateFor(station) }))
  const total = estimates.reduce((sum, estimate) => sum + estimate.minutes, 0)
  const guessCount = estimates.filter((estimate) => estimate.basis === 'guess').length
  const guessNote =
    guessCount === 0 ? '' : guessCount === estimates.length ? ', guessed' : ', partly guessed'
  return (
    <p className="hint plate-lines">
      Lines: about {total} min (
      {estimates.map((estimate) => `${estimate.station} ${estimate.minutes}`).join(', ')})
      {guessNote}.
    </p>
  )
}

/** "Any long lines?" with a button per station on the logged plate. */
export function LongLineButtons({ logged }: { logged: LoggedMeal }) {
  const likes = useLikes()
  const stations = [...new Set(logged.dishes.map((dish) => dish.stationName))].filter(
    (station) => station !== NOT_FROM_MENU,
  )
  if (stations.length === 0) return null
  return (
    <div className="long-lines">
      <p className="hint">Any long lines? Tap a station so the app plans around it next time.</p>
      <div className="chip-row" role="group" aria-label="Stations with a long line">
        {stations.map((station) => {
          const long = logged.longLines?.includes(station) ?? false
          return (
            <button
              key={station}
              type="button"
              className="chip"
              aria-pressed={long}
              onClick={() => likes.actions.markLongLine(logged.id, station, !long)}
            >
              {long ? `${station}: long line ✓` : station}
            </button>
          )
        })}
      </div>
    </div>
  )
}
