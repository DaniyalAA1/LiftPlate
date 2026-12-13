import { useState, type CSSProperties } from 'react'
import { campusClock } from '../menuDisplay.ts'
import { weekStart } from '../plan/redMeat.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { ActiveWorkout } from './ActiveWorkout.tsx'
import { DayCard } from './DayCard.tsx'
import { GymCard } from './GymCard.tsx'
import { adaptToGym, coverageOptions, GYM_PRESETS, matchingPreset } from './gym.ts'
import { InjuryCard } from './InjuryCard.tsx'
import { asProgram, fromProgram, isMyWorkoutId, type MyWorkouts } from './myWorkouts.ts'
import { MyWorkoutsCard } from './MyWorkoutsCard.tsx'
import { PastWorkouts } from './PastWorkouts.tsx'
import { ProgressGuide } from './ProgressGuide.tsx'
import { findExercise, muscleLabel, MUSCLES } from './exercises.ts'
import { UpNextCard } from './UpNextCard.tsx'
import { workoutChoices } from './upNext.ts'
import { WorkoutPage } from './WorkoutPage.tsx'
import { addDay, renameProgram, setWeightUnit, toggleWeekday } from './programEditing.ts'
import {
  activeSession,
  doneSetCount,
  finishSession,
  personalBests,
  sessionVolume,
  startSession,
  type WeightUnit,
  type WorkoutSession,
} from './sessions.ts'
import { WorkoutPhoto } from './WorkoutPhoto.tsx'
import {
  DEFAULT_WEEKDAYS,
  MAX_DAYS,
  VOLUME_GUIDE,
  WEEKDAYS,
  weekdayOf,
  weekLayout,
  blankProgram,
  coverage,
  droppedByRefresh,
  newerTemplate,
  refreshFromTemplate,
  TEMPLATES_VERSION,
  programFromTemplate,
  recommendTemplate,
  TEMPLATES,
  volumeLevel,
  weeklySets,
  type Program,
  type ProgramDay,
  type ProgramTemplate,
} from './programs.ts'

type TrainScreenProps = {
  program: Program | null
  sessions: WorkoutSession[]
  profile: Profile | null
  onChange: (program: Program | null) => void
  onChangeSessions: (sessions: WorkoutSession[]) => void
  myWorkouts: MyWorkouts
  /** Returns false if the browser could not save them. */
  onChangeMyWorkouts: (myWorkouts: MyWorkouts) => boolean
}

type FinishedNote = {
  sessionId: string
  dayName: string
  sets: number
  volume: number
  unit: WeightUnit
  minutes: number | null
  calories: number | null
  bests: string[]
}

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/** The training plan: choosing a split, seeing the week, and logging workouts. */
export function TrainScreen({
  program,
  sessions,
  profile,
  onChange,
  onChangeSessions,
  myWorkouts,
  onChangeMyWorkouts,
}: TrainScreenProps) {
  const workoutLog = useWorkoutLog()
  const [today] = useState(() => campusClock(new Date()).date)
  const [finishedNote, setFinishedNote] = useState<FinishedNote | null>(null)
  // The plan being replaced, so the new one keeps its gym and injury settings.
  const [replaced, setReplaced] = useState<Program | null>(null)

  const [saveFailed, setSaveFailed] = useState(false)
  // The workout whose page is open, with its progress graph.
  const [openId, setOpenId] = useState<string | null>(null)
  const unit = program?.weightUnit ?? (profile?.units === 'metric' ? 'kg' : 'lb')
  const workoutsProgram = asProgram(myWorkouts, program, unit)

  function changeWorkoutsProgram(changed: Program) {
    setSaveFailed(!onChangeMyWorkouts(fromProgram(changed)))
  }

  const active = activeSession(sessions)
  const activeIsMine = active !== null && isMyWorkoutId(active.dayId)
  const activeProgram = activeIsMine ? workoutsProgram : program
  if (active && activeProgram) {
    const replace = (updated: WorkoutSession) =>
      onChangeSessions(sessions.map((each) => (each.id === updated.id ? updated : each)))
    return (
      <ActiveWorkout
        program={activeProgram}
        session={active}
        sessions={sessions}
        onChange={replace}
        inMyWorkouts={activeIsMine}
        onChangeProgram={activeIsMine ? changeWorkoutsProgram : onChange}
        onDiscard={() => onChangeSessions(sessions.filter((each) => each.id !== active.id))}
        onFinish={() => {
          const earlier = sessions.filter((each) => each.id !== active.id)
          const { session, workout } = finishSession(active, new Date(), profile?.weightKg ?? null)
          replace(session)
          if (workout) workoutLog.add(workout)
          setFinishedNote({
            sessionId: session.id,
            dayName: session.dayName,
            sets: doneSetCount(session),
            volume: sessionVolume(session),
            unit: session.unit,
            minutes: workout?.minutes ?? null,
            calories: workout?.calories ?? null,
            bests: personalBests(session, earlier).map(
              (best) =>
                `${findExercise(best.exerciseId, activeProgram.customExercises)?.name ?? 'Exercise'}: ${best.weight} ${session.unit} × ${best.reps}`,
            ),
          })
          window.scrollTo?.({ top: 0 })
        }}
      />
    )
  }

  function start(from: Program, day: ProgramDay) {
    setFinishedNote(null)
    onChangeSessions([...sessions, startSession(from, day, today, sessions, new Date())])
    window.scrollTo?.({ top: 0 })
  }

  function open(dayId: string) {
    setOpenId(dayId)
    window.scrollTo?.({ top: 0 })
  }

  const opened = workoutChoices(program, workoutsProgram).find((choice) => choice.day.id === openId)
  if (opened)
    return (
      <WorkoutPage
        day={opened.day}
        source={opened.source}
        sessions={sessions}
        today={today}
        onStart={() => {
          setOpenId(null)
          start(opened.source, opened.day)
        }}
        onBack={() => setOpenId(null)}
      />
    )

  const finishedCard = finishedNote && (
    <FinishedCard note={finishedNote} profile={profile} onClose={() => setFinishedNote(null)} />
  )
  const upNextCard = (
    <UpNextCard
      program={program}
      myWorkouts={workoutsProgram}
      sessions={sessions}
      today={today}
      onStart={start}
    />
  )
  const myWorkoutsCard = (
    <MyWorkoutsCard
      program={workoutsProgram}
      sessions={sessions}
      saveFailed={saveFailed}
      onChange={changeWorkoutsProgram}
      onStart={(workout) => start(workoutsProgram, workout)}
      onOpen={(workout) => open(workout.id)}
    />
  )
  const pastWorkouts = (
    <PastWorkouts
      // A photo added on the finished card shows here once that card is closed.
      key={finishedNote?.sessionId ?? 'none'}
      sessions={sessions.filter((session) => session.id !== finishedNote?.sessionId)}
      customExercises={workoutsProgram.customExercises}
    />
  )

  if (program === null)
    return (
      <>
        {finishedCard}
        {upNextCard}
        <PlanPicker
          initialMissing={replaced?.missingEquipment ?? []}
          onChoose={(chosen) =>
            onChange(
              adaptToGym({
                ...chosen,
                weightUnit: replaced?.weightUnit ?? (profile?.units === 'metric' ? 'kg' : 'lb'),
                avoidJoints: replaced?.avoidJoints ?? [],
                notAtGym: replaced?.notAtGym ?? [],
              }).program,
            )
          }
        />
        {myWorkoutsCard}
        <ProgressGuide />
        {pastWorkouts}
      </>
    )

  return (
    <>
      {finishedCard}
      {upNextCard}
      {myWorkoutsCard}
      <ProgressGuide />
      <PlanView
        program={program}
        sessions={sessions}
        today={today}
        onChange={onChange}
        onReplace={() => {
          setReplaced(program)
          onChange(null)
        }}
        onOpen={(day) => open(day.id)}
      />
      {pastWorkouts}
    </>
  )
}

function FinishedCard({
  note,
  profile,
  onClose,
}: {
  note: FinishedNote
  profile: Profile | null
  onClose: () => void
}) {
  let calorieLine = 'Set up your profile to count its calories toward your day.'
  if (note.calories !== null) {
    const style = profile?.workoutCalories
    calorieLine =
      style === 'trackOnly'
        ? `About ${formatNumber(note.calories)} calories burned; your targets stay the same, as set in your profile.`
        : `About ${formatNumber(note.calories)} calories burned, logged on Today; your next plates have room for ${style === 'all' ? 'all' : 'half'} of it.`
  }
  return (
    <section
      className="today-card train-card finished-card"
      role="status"
      aria-label="Workout saved"
    >
      <h2>{note.dayName} done!</h2>
      <p className="finished-stats">
        {note.sets} {note.sets === 1 ? 'set' : 'sets'} · {formatNumber(note.volume)} {note.unit}{' '}
        moved{note.minutes !== null ? ` · ${note.minutes} min` : ''}
      </p>
      {note.bests.length > 0 && (
        <div className="personal-bests">
          <strong>New personal {note.bests.length === 1 ? 'best' : 'bests'}</strong>
          <ul>
            {note.bests.map((best) => (
              <li key={best}>🏆 {best}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="hint">{calorieLine}</p>
      <WorkoutPhoto sessionId={note.sessionId} workoutName={note.dayName} />
      <button type="button" className="small-button" onClick={onClose}>
        OK
      </button>
    </section>
  )
}

function UpdateCard({
  program,
  onChange,
}: {
  program: Program
  onChange: (program: Program) => void
}) {
  const template = newerTemplate(program)
  if (!template) return null
  const dropped = droppedByRefresh(program, template)
  return (
    <section className="today-card train-card update-card" aria-label="Plan update">
      <p>
        <strong>An improved {template.name} is ready.</strong> Rebuilt from the research in “How
        these plans are built”: every muscle twice a week, 10 or more sets a week for the big ones,
        and direct work for every part of each muscle.
      </p>
      <p className="hint">
        Your training days, units, gym and injury settings, and starting weights stay.
        {dropped.length > 0 &&
          ` Not in the new version: ${dropped.join(', ')}; add any back after.`}
      </p>
      <div className="button-row">
        <button
          type="button"
          className="small-button"
          onClick={() => onChange(adaptToGym(refreshFromTemplate(program, template)).program)}
        >
          Update my plan
        </button>
        <button
          type="button"
          className="small-button"
          onClick={() => onChange({ ...program, templateVersion: TEMPLATES_VERSION })}
        >
          Keep mine
        </button>
      </div>
    </section>
  )
}

function CoverageList({ program }: { program: Program }) {
  const checks = coverage(program)
  const missing = checks.filter((check) => !check.covered)
  return (
    <div className="coverage">
      {missing.length === 0 ? (
        <p className="save-confirmation">✓ Every part of every muscle gets direct work.</p>
      ) : (
        <div className="notice" role="note">
          <p>
            <strong>Not trained directly yet:</strong>
          </p>
          <ul>
            {missing.map((check) => {
              const limited = program.missingEquipment.length > 0 || program.notAtGym.length > 0
              const options = coverageOptions(program, check.id)
              let tip = `add ${check.tip}`
              if (limited)
                tip =
                  options.length > 0
                    ? `add ${options.join(' or ')}`
                    : 'nothing at your gym trains this directly'
              return (
                <li key={check.id}>
                  {check.label}: {tip}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <details className="how-built">
        <summary>How these plans are built</summary>
        <ul>
          <li>
            <strong>10 to 20 hard sets per muscle a week.</strong> More sets build more muscle, with
            smaller gains past about 10 (Pelland and colleagues, 2024, 67 studies). On a cut, 10 or
            more helps keep muscle (Roth, Schoenfeld and Behringer, 2022).
          </li>
          <li>
            <strong>Each muscle twice a week.</strong> Spreading the sets keeps any one muscle under
            about 10 sets a session, where extra sets stop adding much.
          </li>
          <li>
            <strong>Every part of each muscle.</strong> Overhead triceps extensions grew the triceps
            more than pushdowns, and seated leg curls grew the hamstrings more than lying ones (Maeo
            and colleagues). Leg extensions grow the front of the thigh that squats barely reach.
            Side and rear delts need raises and flies, since presses work the front. Hip thrusts and
            squats grew the glutes about equally (Plotkin and colleagues, 2023).
          </li>
          <li>
            <strong>How to do each set.</strong> Big lifts first for 5 to 10 reps, smaller ones for
            10 to 20. Stop 1 to 3 reps before you could not do another. Rest at least 1½ minutes, as
            short rests built less (Singer and colleagues, 2024); the timer does this.
          </li>
          <li>
            <strong>Getting stronger.</strong> When you hit the top of the rep range on every set,
            the app offers 5 lb more next time.
          </li>
        </ul>
      </details>
    </div>
  )
}

function PlanPicker({
  initialMissing,
  onChoose,
}: {
  initialMissing: Program['missingEquipment']
  onChoose: (program: Program) => void
}) {
  const [daysPerWeek, setDaysPerWeek] = useState<number | null>(null)
  const [missing, setMissing] = useState(initialMissing)
  const gym = matchingPreset(missing)
  const choose = (chosen: Program) => onChoose({ ...chosen, missingEquipment: missing })
  const recommended = daysPerWeek === null ? null : recommendTemplate(daysPerWeek)
  const weekdays = daysPerWeek === null ? [] : DEFAULT_WEEKDAYS[daysPerWeek]
  const others = TEMPLATES.filter((template) => template !== recommended)

  return (
    <section className="today-card train-card" aria-labelledby="plan-picker-heading">
      <h2 id="plan-picker-heading">Your training plan</h2>
      <p className="hint">
        Pick how many days a week you can lift, and the app suggests the split that fits best. You
        can change every day, exercise, and set afterward.
      </p>
      <div className="field">
        <span className="field-label" id="days-label">
          Days a week
        </span>
        <div className="segmented days-choice" role="group" aria-labelledby="days-label">
          {Array.from({ length: MAX_DAYS }, (_, index) => index + 1).map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={daysPerWeek === count}
              onClick={() => setDaysPerWeek(count)}
            >
              {count}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label" id="gym-label">
          Your gym
        </span>
        <div className="segmented gym-choice" role="group" aria-labelledby="gym-label">
          {GYM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={gym?.id === preset.id}
              onClick={() => setMissing(preset.missing)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {gym === null && (
          <span className="hint">Your own mix of equipment, from your last plan.</span>
        )}
      </div>

      {recommended && daysPerWeek !== null && (
        <div className="recommended-plan" role="status">
          <span className="recommended-badge">Best for {daysPerWeek} days</span>
          <TemplateSummary template={recommended} />
          <p className="hint">{recommended.why}</p>
          {daysPerWeek === 1 && (
            <p className="hint">
              One day a week keeps strength on a cut; a second day, when you can, adds a lot.
            </p>
          )}
          {daysPerWeek === 7 && (
            <p className="hint">
              Muscles grow while resting, so the app plans 6 days; tap the seventh on if you mean
              it.
            </p>
          )}
          <button
            type="button"
            className="primary-button"
            onClick={() =>
              choose(
                programFromTemplate(
                  recommended,
                  daysPerWeek === 7 ? DEFAULT_WEEKDAYS[6] : weekdays,
                ),
              )
            }
          >
            Use {recommended.name}
          </button>
        </div>
      )}

      <h3 className="plan-list-heading">
        {recommended ? 'Or pick another split' : 'Or pick a split'}
      </h3>
      <ul className="template-list">
        {others.map((template) => (
          <li key={template.id}>
            <TemplateSummary template={template} />
            <button
              type="button"
              className="small-button"
              onClick={() =>
                choose(
                  programFromTemplate(
                    template,
                    daysPerWeek !== null && daysPerWeek < 7
                      ? weekdays
                      : DEFAULT_WEEKDAYS[Math.min(6, template.days.length)],
                  ),
                )
              }
            >
              Use {template.name}
            </button>
          </li>
        ))}
        <li>
          <strong className="template-name">Build my own</strong>
          <p className="hint">Start from one empty day and add exercises you like.</p>
          <button
            type="button"
            className="small-button"
            onClick={() => choose(blankProgram(daysPerWeek ? weekdays : DEFAULT_WEEKDAYS[3]))}
          >
            Start from scratch
          </button>
        </li>
      </ul>
    </section>
  )
}

function TemplateSummary({ template }: { template: ProgramTemplate }) {
  return (
    <div className="template-summary">
      <strong className="template-name">{template.name}</strong>
      <p className="hint">{template.summary}</p>
      <ul className="day-chips" aria-label={`${template.name} days`}>
        {template.days.map((day) => (
          <li key={day.name}>{day.name}</li>
        ))}
      </ul>
    </div>
  )
}

function PlanView({
  program,
  sessions,
  today,
  onChange,
  onReplace,
  onOpen,
}: {
  program: Program
  sessions: WorkoutSession[]
  today: string
  onChange: (program: Program) => void
  onReplace: () => void
  onOpen: (day: ProgramDay) => void
}) {
  const thisWeek = weekStart(today)
  const trainedWeekdays = new Set(
    sessions
      .filter((session) => session.finishedAt !== null && weekStart(session.date) === thisWeek)
      .map((session) => weekdayOf(session.date)),
  )
  const [editing, setEditing] = useState(false)
  const [confirmingReplace, setConfirmingReplace] = useState(false)
  const [planName, setPlanName] = useState(program.name)
  const layout = weekLayout(program)
  const todayWeekday = weekdayOf(today)
  // Small muscles, such as forearms, only show once the plan trains them.
  const volume = weeklySets(program).filter(
    ({ muscle, sets }) => sets > 0 || !MUSCLES.find((each) => each.value === muscle)?.small,
  )
  const trainingDays = program.trainingWeekdays.length
  const rotates = trainingDays > 0 && trainingDays % program.days.length !== 0

  return (
    <>
      <section className="today-card train-card" aria-labelledby="plan-heading">
        <div className="plan-title-row">
          {editing ? (
            <label className="field plan-name-field">
              <span className="field-label">Plan name</span>
              <input
                type="text"
                value={planName}
                onChange={(event) => setPlanName(event.target.value)}
                onBlur={() => {
                  const renamed = renameProgram(program, planName)
                  setPlanName(renamed.name)
                  onChange(renamed)
                }}
              />
            </label>
          ) : (
            <h2 id="plan-heading">{program.name}</h2>
          )}
          <button
            type="button"
            className="small-button"
            aria-pressed={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? 'Done' : 'Edit plan'}
          </button>
        </div>

        <ol className="week-strip" aria-label="This week">
          {WEEKDAYS.map((weekday, index) => {
            const planned = layout[index]
            const trained = trainedWeekdays.has(index)
            const label = `${weekday}: ${planned ?? 'rest'}${trained ? ', done' : ''}${index === todayWeekday ? ', today' : ''}`
            const content = (
              <>
                <span className="week-day">{weekday}</span>
                <span className="week-plan">{planned ?? 'Rest'}</span>
                {trained && (
                  <span className="week-done" aria-hidden="true">
                    ✓
                  </span>
                )}
              </>
            )
            return (
              <li
                key={weekday}
                className={`week-cell${planned ? ' is-training' : ''}${trained ? ' is-done' : ''}${index === todayWeekday ? ' is-today' : ''}`}
              >
                {editing ? (
                  <button
                    type="button"
                    aria-pressed={planned !== null}
                    aria-label={`${weekday}: train`}
                    onClick={() => onChange(toggleWeekday(program, index))}
                  >
                    {content}
                  </button>
                ) : (
                  <span aria-label={label}>{content}</span>
                )}
              </li>
            )
          })}
        </ol>
        {editing && (
          <>
            <p className="hint">Tap a day to train on it or rest.</p>
            <div className="field">
              <span className="field-label" id="unit-label">
                Weights in
              </span>
              <div className="segmented" role="group" aria-labelledby="unit-label">
                {(['lb', 'kg'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    aria-pressed={program.weightUnit === unit}
                    onClick={() => onChange(setWeightUnit(program, unit))}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {trainingDays === 0 && (
          <p className="notice">No training days picked yet. Tap Edit plan, then the days.</p>
        )}
        {rotates && (
          <p className="hint">
            {program.days.length} plan days over {trainingDays} training{' '}
            {trainingDays === 1 ? 'day' : 'days'} a week: the days rotate, so each workout picks up
            where the last one left off.
          </p>
        )}

        {confirmingReplace ? (
          <div className="logged-note" role="alert">
            <p>Choose a new plan? This one, with your changes, will be replaced.</p>
            <div className="button-row">
              <button type="button" className="small-button" onClick={onReplace}>
                Yes, choose a new plan
              </button>
              <button
                type="button"
                className="small-button"
                onClick={() => setConfirmingReplace(false)}
              >
                Keep this plan
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link-button" onClick={() => setConfirmingReplace(true)}>
            Choose a different plan
          </button>
        )}
      </section>

      <UpdateCard program={program} onChange={onChange} />
      <GymCard program={program} onChange={onChange} />
      <InjuryCard program={program} onChange={onChange} />

      <section className="today-card train-card volume-card" aria-labelledby="volume-heading">
        <h2 id="volume-heading">Sets per muscle each week</h2>
        <p className="hint">
          About {VOLUME_GUIDE.low} to {VOLUME_GUIDE.high} hard sets a week grows a muscle for most
          people; the shaded band shows that range. Fewer still holds on to muscle on a cut.
        </p>
        <ul className="volume-bars">
          {volume.map(({ muscle, sets }) => {
            const level = volumeLevel(sets)
            const scaleMax = 26
            return (
              <li key={muscle} className={`volume-row volume-${level}`}>
                <span className="volume-muscle">{muscleLabel(muscle)}</span>
                <span
                  className="volume-track"
                  style={
                    {
                      '--band-start': `${(VOLUME_GUIDE.low / scaleMax) * 100}%`,
                      '--band-end': `${(VOLUME_GUIDE.high / scaleMax) * 100}%`,
                    } as CSSProperties
                  }
                >
                  <span
                    className="volume-fill"
                    style={{ width: `${Math.min(100, (sets / scaleMax) * 100)}%` }}
                  />
                </span>
                <span className="volume-sets">
                  {sets} <span className="visually-hidden">sets, {level}</span>
                </span>
              </li>
            )
          })}
        </ul>
        <CoverageList program={program} />
      </section>

      {program.days.map((day, index) => (
        <DayCard
          key={`${day.id}-${program.weightUnit}`}
          program={program}
          sessions={sessions}
          day={day}
          position={index}
          editing={editing}
          onChange={onChange}
          onOpen={editing ? undefined : onOpen}
        />
      ))}
      {editing && program.days.length < MAX_DAYS && (
        <button
          type="button"
          className="primary-button add-day-button"
          onClick={() => onChange(addDay(program))}
        >
          Add a day
        </button>
      )}
    </>
  )
}
