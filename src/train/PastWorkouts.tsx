import { useState } from 'react'
import { findExercise, type CustomExercise } from './exercises.ts'
import { formatDay } from './formatDay.ts'
import {
  describeSet,
  doneSetCount,
  finishedSessions,
  sessionVolume,
  type WorkoutSession,
} from './sessions.ts'
import { WorkoutPhoto } from './WorkoutPhoto.tsx'

const SHOWN_AT_FIRST = 5

type PastWorkoutsProps = { sessions: WorkoutSession[]; customExercises: CustomExercise[] }

/** Every finished workout, newest first; tapping one shows its sets and photo. */
export function PastWorkouts({ sessions, customExercises }: PastWorkoutsProps) {
  const [shown, setShown] = useState(SHOWN_AT_FIRST)
  const [openId, setOpenId] = useState<string | null>(null)
  const finished = finishedSessions(sessions)
  if (finished.length === 0) return null

  return (
    <section className="today-card train-card" aria-labelledby="past-workouts-heading">
      <h2 id="past-workouts-heading">Past workouts</h2>
      <ul className="past-workout-list">
        {finished.slice(0, shown).map((session) => {
          const open = openId === session.id
          const sets = doneSetCount(session)
          return (
            <li key={session.id}>
              <button
                type="button"
                className="past-workout"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : session.id)}
              >
                <span className="own-plate-name">{session.dayName}</span>
                <span className="own-plate-detail">
                  {formatDay(session.date)} · {sets} {sets === 1 ? 'set' : 'sets'} ·{' '}
                  {Math.round(sessionVolume(session)).toLocaleString('en-US')} {session.unit} moved
                </span>
              </button>
              {open && (
                <div className="past-workout-details">
                  <ul>
                    {session.exercises.map((exercise, index) => {
                      const done = exercise.sets.filter((set) => set.done)
                      if (done.length === 0) return null
                      return (
                        <li key={index}>
                          <strong>
                            {findExercise(exercise.exerciseId, customExercises)?.name ??
                              'Your own exercise'}
                          </strong>
                          :{' '}
                          {done
                            .map((set) => describeSet(set, session.unit, session.unit))
                            .join(', ')}
                        </li>
                      )
                    })}
                  </ul>
                  <WorkoutPhoto sessionId={session.id} workoutName={session.dayName} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {finished.length > shown && (
        <button
          type="button"
          className="link-button"
          onClick={() => setShown(shown + SHOWN_AT_FIRST)}
        >
          Show more
        </button>
      )}
    </section>
  )
}
