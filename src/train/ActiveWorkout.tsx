import { useEffect, useRef, useState } from 'react'
import { HowTo } from './HowTo.tsx'
import { findExercise, restSeconds } from './exercises.ts'
import { planStartWeight } from './programEditing.ts'
import type { Program } from './programs.ts'
import { ProgressGoal } from './ProgressGoal.tsx'
import { progressTip } from './progression.ts'
import { markNotAtGym } from './gym.ts'
import { LighterNote } from './LighterNote.tsx'
import { SwapList } from './SwapList.tsx'
import {
  addSet,
  baselines,
  cleanReps,
  cleanWeight,
  describeSet,
  doneSetCount,
  heaviestSet,
  lastTime,
  lighterLastTime,
  removeSet,
  sessionVolume,
  setLighterOnPurpose,
  stepWeight,
  swapSessionExercise,
  toggleSetDone,
  updateSet,
  WEIGHT_STEP,
  withinWorkoutBaseline,
  type SetBaseline,
  type WorkoutSession,
} from './sessions.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(seconds / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  if (minutes < 60) return `${minutes}:${rest}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
}

/** Ticks every second while mounted, for the clocks. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/**
 * A number box that saves on every key, so a weight typed right before tapping ✓ or
 * Finish is never lost. What is typed stays as it is until the student leaves the box,
 * so "13." can become "13.5"; a change from outside, such as + or −, replaces it.
 */
function NumberField({
  value,
  placeholder,
  label,
  step,
  clean,
  onCommit,
}: {
  value: number | null
  placeholder: number | null
  label: string
  step: 'decimal' | 'numeric'
  /** Rounds a number and keeps it in range, the same way saving does. */
  clean: (value: number | null) => number | null
  onCommit: (value: number | null) => void
}) {
  const asText = (number: number | null) => (number === null ? '' : String(number))
  const [text, setText] = useState(asText(value))
  const [savedValue, setSavedValue] = useState(value)
  if (value !== savedValue) {
    setSavedValue(value)
    setText(asText(value))
  }

  function change(typed: string) {
    const number = Number(typed)
    const cleaned = clean(typed.trim() === '' || !Number.isFinite(number) ? null : number)
    setText(typed)
    setSavedValue(cleaned)
    onCommit(cleaned)
  }
  return (
    <input
      type="number"
      inputMode={step}
      aria-label={label}
      value={text}
      placeholder={placeholder === null ? '—' : String(placeholder)}
      onChange={(event) => change(event.target.value)}
      onBlur={() => setText(asText(value))}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}

type ActiveWorkoutProps = {
  program: Program
  session: WorkoutSession
  sessions: WorkoutSession[]
  /** True for one of the student's saved workouts, which leaves the plan alone. */
  inMyWorkouts: boolean
  onChange: (session: WorkoutSession) => void
  onChangeProgram: (program: Program) => void
  onFinish: () => void
  onDiscard: () => void
}

/** The workout in progress: each exercise's sets, last time's numbers, and a rest timer. */
export function ActiveWorkout({
  program,
  session,
  sessions,
  inMyWorkouts,
  onChange,
  onChangeProgram,
  onFinish,
  onDiscard,
}: ActiveWorkoutProps) {
  const now = useNow()
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null)
  const [restLength, setRestLength] = useState(90)
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const [finishProblem, setFinishProblem] = useState<string | null>(null)
  const [swappingIndex, setSwappingIndex] = useState<number | null>(null)
  // Earlier workouts only: this one is not finished, so it is not its own "last time".
  const history = sessions.filter((each) => each.id !== session.id)
  const unit = session.unit
  const totalSets = session.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
  const done = doneSetCount(session)
  const restLeft = restEndsAt === null ? null : (restEndsAt - now) / 1000

  // Buzz once when a rest runs out, not on every tick after.
  const buzzedFor = useRef<number | null>(null)
  useEffect(() => {
    if (restEndsAt !== null && restEndsAt <= now && buzzedFor.current !== restEndsAt) {
      buzzedFor.current = restEndsAt
      navigator.vibrate?.([200, 100, 200])
    }
  }, [restEndsAt, now])

  function startRest(seconds: number) {
    setRestLength(seconds)
    setRestEndsAt(now + seconds * 1000)
  }

  /** Sets the weight of every set not done yet. */
  function fillWeights(exerciseIndex: number, weightFor: (setIndex: number) => number | null) {
    let updated = session
    session.exercises[exerciseIndex].sets.forEach((set, setIndex) => {
      if (!set.done)
        updated = updateSet(updated, exerciseIndex, setIndex, { weight: weightFor(setIndex) })
    })
    onChange(updated)
  }

  function finish() {
    if (done === 0) {
      setFinishProblem('Check off at least one set to save this workout, or discard it.')
      return
    }
    onFinish()
  }

  return (
    <div className="active-workout">
      <section className="today-card train-card workout-header" aria-labelledby="workout-heading">
        <h2 id="workout-heading">{session.dayName}</h2>
        <dl className="workout-stats">
          <div>
            <dt>Time</dt>
            <dd>{formatClock((now - new Date(session.startedAt).getTime()) / 1000)}</dd>
          </div>
          <div>
            <dt>Sets</dt>
            <dd>
              {done}/{totalSets}
            </dd>
          </div>
          <div>
            <dt>Moved</dt>
            <dd>
              {formatNumber(sessionVolume(session))} {unit}
            </dd>
          </div>
        </dl>
        <div
          className="workout-progress"
          role="progressbar"
          aria-label="Sets done"
          aria-valuemin={0}
          aria-valuemax={totalSets}
          aria-valuenow={done}
        >
          <span style={{ width: `${totalSets === 0 ? 0 : (done / totalSets) * 100}%` }} />
        </div>
        <p className="hint">
          Gray numbers are last time’s. Tap ✓ to do the same again, or type a new weight or use −
          and + first.
        </p>
      </section>

      {session.exercises.map((sessionExercise, exerciseIndex) => {
        const exercise = findExercise(sessionExercise.exerciseId, program.customExercises)
        const name = exercise?.name ?? 'Exercise'
        const startWeight = planStartWeight(program, sessionExercise.exerciseId)
        const setBaselines: SetBaseline[] = baselines(
          {
            exerciseId: sessionExercise.exerciseId,
            sets: sessionExercise.sets.length,
            startWeight,
          },
          program.weightUnit,
          unit,
          history,
        )
        const previous = lastTime(sessionExercise.exerciseId, history)
        const heaviest = heaviestSet(sessionExercise.exerciseId, history, unit)
        const heaviestToday = heaviestSet(
          sessionExercise.exerciseId,
          [{ ...session, finishedAt: session.startedAt }],
          unit,
        )
        const beatsHeaviest =
          heaviest !== null && heaviestToday !== null && heaviestToday.weight > heaviest.weight
        const lighter = lighterLastTime(
          {
            exerciseId: sessionExercise.exerciseId,
            repMin: sessionExercise.repMin,
            setCount: sessionExercise.sets.length,
          },
          history,
          unit,
        )
        // With a lighter last time, its note is the only advice, so the two never conflict.
        const tip = lighter ? null : progressTip(sessionExercise, history, unit, session.date)
        const allDone = sessionExercise.sets.every((set) => set.done)
        const range =
          sessionExercise.repMin === sessionExercise.repMax
            ? `${sessionExercise.repMin}`
            : `${sessionExercise.repMin}–${sessionExercise.repMax}`
        return (
          <section
            key={`${sessionExercise.exerciseId}-${exerciseIndex}`}
            className={`today-card train-card lift-card${allDone ? ' is-done' : ''}`}
            aria-label={name}
          >
            <div className="plan-title-row">
              <h3>{name}</h3>
              <span className="exercise-scheme">
                {sessionExercise.sets.length} × {range}
              </span>
            </div>
            {previous ? (
              <p className="hint last-time">
                Last time:{' '}
                {previous.sets.map((set) => `${set.weight ?? 0}×${set.reps ?? 0}`).join(', ')}{' '}
                {previous.unit}
              </p>
            ) : (
              <p className="hint last-time">
                First time logging this
                {startWeight ? `: starting at ${startWeight} ${program.weightUnit}` : ''}.
              </p>
            )}
            <p className="heaviest">
              {beatsHeaviest ? (
                <strong role="status">
                  🏆 New heaviest: {describeSet(heaviestToday, unit, unit)}
                </strong>
              ) : (
                <>
                  Heaviest:{' '}
                  <strong>
                    {heaviest ? describeSet(heaviest, unit, unit) : 'no weight logged yet'}
                  </strong>
                </>
              )}
            </p>
            {lighter && !allDone && (
              <LighterNote
                drop={lighter}
                sets={sessionExercise.sets}
                onPurpose={sessionExercise.lighterOnPurpose === true}
                unit={unit}
                onUseHeavier={() =>
                  fillWeights(exerciseIndex, (setIndex) => lighter.weights[setIndex])
                }
                onChangePurpose={(onPurpose) =>
                  onChange(setLighterOnPurpose(session, exerciseIndex, onPurpose))
                }
              />
            )}
            {tip && !allDone && (
              <ProgressGoal
                tip={tip}
                repMin={sessionExercise.repMin}
                repMax={sessionExercise.repMax}
                sets={sessionExercise.sets}
                unit={unit}
                onUseWeight={(weight) => fillWeights(exerciseIndex, () => weight)}
              />
            )}
            <HowTo exerciseId={sessionExercise.exerciseId} name={name} />
            <div className="set-table" role="table" aria-label={`${name} sets`}>
              <div className="set-row set-head" role="row">
                <span role="columnheader">Set</span>
                <span role="columnheader">{unit}</span>
                <span role="columnheader">Reps</span>
                <span role="columnheader">
                  <span className="visually-hidden">Done</span>
                </span>
              </div>
              {sessionExercise.sets.map((set, setIndex) => {
                const baseline = withinWorkoutBaseline(
                  setBaselines[setIndex],
                  sessionExercise.sets,
                  setIndex,
                )
                const lastSet = previous?.sets[setIndex]
                const label = `${name} set ${setIndex + 1}`
                return (
                  <div key={setIndex} className={`set-row${set.done ? ' is-done' : ''}`} role="row">
                    <span className="set-number" role="cell">
                      {setIndex + 1}
                    </span>
                    <span className="weight-cell" role="cell">
                      <button
                        type="button"
                        className="step-button"
                        aria-label={`${label}: ${WEIGHT_STEP[unit]} ${unit} less`}
                        onClick={() =>
                          onChange(stepWeight(session, exerciseIndex, setIndex, baseline, -1))
                        }
                      >
                        −
                      </button>
                      <NumberField
                        clean={cleanWeight}
                        value={set.weight}
                        placeholder={baseline.weight}
                        label={`${label} weight`}
                        step="decimal"
                        onCommit={(weight) =>
                          onChange(updateSet(session, exerciseIndex, setIndex, { weight }))
                        }
                      />
                      <button
                        type="button"
                        className="step-button"
                        aria-label={`${label}: ${WEIGHT_STEP[unit]} ${unit} more`}
                        onClick={() =>
                          onChange(stepWeight(session, exerciseIndex, setIndex, baseline, 1))
                        }
                      >
                        +
                      </button>
                    </span>
                    <span className="reps-cell" role="cell">
                      <NumberField
                        clean={cleanReps}
                        value={set.reps}
                        placeholder={baseline.reps ?? sessionExercise.repMin}
                        label={`${label} reps`}
                        step="numeric"
                        onCommit={(reps) =>
                          onChange(updateSet(session, exerciseIndex, setIndex, { reps }))
                        }
                      />
                    </span>
                    <span role="cell">
                      <button
                        type="button"
                        className="check-button"
                        aria-pressed={set.done}
                        aria-label={`${label} done`}
                        onClick={() => {
                          onChange(toggleSetDone(session, exerciseIndex, setIndex, baseline))
                          if (!set.done) startRest(restSeconds(exercise))
                        }}
                      >
                        ✓
                      </button>
                    </span>
                    {previous && lastSet && (
                      <span className="set-last" role="cell">
                        Last time {describeSet(lastSet, previous.unit, unit)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="button-row compact">
              <button
                type="button"
                className="small-button"
                onClick={() => onChange(addSet(session, exerciseIndex))}
              >
                + Add set
              </button>
              <button
                type="button"
                className="small-button"
                disabled={
                  sessionExercise.sets.length <= 1 || sessionExercise.sets.every((set) => set.done)
                }
                onClick={() => onChange(removeSet(session, exerciseIndex))}
              >
                − Remove set
              </button>
              <button
                type="button"
                className="small-button"
                aria-expanded={swappingIndex === exerciseIndex}
                onClick={() =>
                  setSwappingIndex(swappingIndex === exerciseIndex ? null : exerciseIndex)
                }
              >
                Swap for today
              </button>
            </div>
            {swappingIndex === exerciseIndex && (
              <SwapList
                program={program}
                exerciseId={sessionExercise.exerciseId}
                exerciseName={name}
                scope="for today"
                inMyWorkouts={inMyWorkouts}
                onPick={(exerciseId, notAtGym) => {
                  setSwappingIndex(null)
                  onChange(swapSessionExercise(session, exerciseIndex, exerciseId))
                  if (notAtGym)
                    onChangeProgram(markNotAtGym(program, sessionExercise.exerciseId, exerciseId))
                }}
                onCancel={() => setSwappingIndex(null)}
              />
            )}
          </section>
        )
      })}

      <section className="today-card train-card" aria-label="Finish">
        {finishProblem && (
          <p className="field-error" role="alert">
            {finishProblem}
          </p>
        )}
        <button type="button" className="primary-button" onClick={finish}>
          Finish workout
        </button>
        {confirmingDiscard ? (
          <div className="logged-note" role="alert">
            <p>Discard this workout? Its sets will not be saved.</p>
            <div className="button-row">
              <button type="button" className="small-button" onClick={onDiscard}>
                Yes, discard
              </button>
              <button
                type="button"
                className="small-button"
                onClick={() => setConfirmingDiscard(false)}
              >
                Keep going
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link-button" onClick={() => setConfirmingDiscard(true)}>
            Discard workout
          </button>
        )}
      </section>

      {restLeft !== null && (
        <div
          className={`rest-timer${restLeft <= 0 ? ' is-over' : ''}`}
          role="timer"
          aria-live="off"
        >
          <span
            className="rest-fill"
            style={{ width: `${Math.max(0, Math.min(100, (restLeft / restLength) * 100))}%` }}
          />
          <span className="rest-label">
            {restLeft > 0 ? `Rest ${formatClock(restLeft)}` : 'Rest done: next set!'}
          </span>
          {restLeft > 0 && (
            <button
              type="button"
              className="small-button"
              onClick={() => setRestEndsAt((restEndsAt ?? now) + 30000)}
            >
              +30 s
            </button>
          )}
          <button type="button" className="small-button" onClick={() => setRestEndsAt(null)}>
            {restLeft > 0 ? 'Skip' : 'OK'}
          </button>
        </div>
      )}
    </div>
  )
}
