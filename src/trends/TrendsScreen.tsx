import { useMemo, useState, type FormEvent } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import type { Profile, Units } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import { formatDay } from '../train/formatDay.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { addDays } from '../tracker/weekReport.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { calorieHistory } from './calorieHistory.ts'
import {
  nutritionStats,
  weightStats,
  type NutritionStats,
  type WeightStats,
} from './nutritionStats.ts'
import { CaloriesChart, WeightChart } from './TrendCharts.tsx'
import {
  checkWeight,
  currentTrendKg,
  formatWeeklyChange,
  formatWeight,
  isValidWeightKg,
  MIN_SPAN_DAYS,
  MIN_WEIGH_INS,
  RATE_WINDOW_DAYS,
  typedWeightKg,
  weeklyChange,
  weightRangeText,
  weightTrend,
  describeWeighIn,
  type WeighInDetails,
  type WeightEntry,
} from './weightLog.ts'

const RANGES = [
  { id: 'week', label: 'Week', days: 7 },
  { id: 'month', label: 'Month', days: 30 },
  { id: 'threeMonths', label: '3 months', days: 91 },
  { id: 'all', label: 'All', days: null },
] as const

type RangeId = (typeof RANGES)[number]['id']

// Early weeks of a change in eating move water and stored carbs, not just fat.
const SETTLED_SPAN_DAYS = 21

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/** The time on this device as 24-hour HH:MM, which a time box takes. */
function timeNow(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

type TrendsScreenProps = {
  profile: Profile | null
  today: string
  units: Units
  weights: WeightEntry[]
  onLogWeight: (date: string, kg: number, details: WeighInDetails) => void
  onRemoveWeight: (date: string) => void
  onChangeUnits: (units: Units) => void
  /** Saves a maintenance worked out from weight and food; false if the browser refused. */
  onUseMaintenance: (calories: number) => boolean
}

/** Weigh-ins, their trend, calories beside them, and whether eating matches the goal. */
export function TrendsScreen({
  profile,
  today,
  units,
  weights,
  onLogWeight,
  onRemoveWeight,
  onChangeUnits,
  onUseMaintenance,
}: TrendsScreenProps) {
  const [range, setRange] = useState<RangeId>('month')
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()

  const rangeDays = RANGES.find((each) => each.id === range)!.days
  const firstDate = weights[0]?.date ?? today
  const from =
    rangeDays === null
      ? firstDate < today
        ? firstDate
        : addDays(today, -6)
      : addDays(today, -(rangeDays - 1))
  const trend = useMemo(() => weightTrend(weights), [weights])
  const shownPoints = trend.filter((point) => point.date >= from && point.date <= today)

  const verdictFrom = addDays(today, -(RATE_WINDOW_DAYS - 1))
  const calorieFrom = from < verdictFrom ? from : verdictFrom
  const calories = useMemo(
    () =>
      profile === null
        ? []
        : calorieHistory(profile, calorieFrom, today, {
            loggedMeals: likes.data.meals,
            foods: foodLog.entries,
            workouts: workoutLog.entries,
          }),
    [profile, calorieFrom, today, likes.data.meals, foodLog.entries, workoutLog.entries],
  )
  const shownCalories = calories.filter((day) => day.date >= from)
  const stats = useMemo(
    () =>
      profile === null
        ? null
        : nutritionStats(profile, from, today, {
            loggedMeals: likes.data.meals,
            foods: foodLog.entries,
            workouts: workoutLog.entries,
          }),
    [profile, from, today, likes.data.meals, foodLog.entries, workoutLog.entries],
  )

  return (
    <>
      <section className="today-card" aria-labelledby="weigh-in-heading">
        <h2 id="weigh-in-heading">Log your weight</h2>
        <WeighInForm
          key={units}
          today={today}
          units={units}
          weights={weights}
          onLog={onLogWeight}
          onChangeUnits={onChangeUnits}
          profileFollows={profile !== null}
        />
      </section>

      <section className="today-card" aria-labelledby="on-track-heading">
        <h2 id="on-track-heading">Is your eating on track?</h2>
        <Verdict
          profile={profile}
          today={today}
          units={units}
          weights={weights}
          loggedCalories={calories
            .filter((day) => day.date >= verdictFrom && !day.isToday)
            .map((day) => day.eaten)}
          onUseMaintenance={onUseMaintenance}
        />
      </section>

      <section className="today-card" aria-labelledby="trends-heading">
        <h2 id="trends-heading">Trends</h2>
        <div className="segmented trend-ranges" role="group" aria-label="Time shown">
          {RANGES.map((each) => (
            <button
              key={each.id}
              type="button"
              aria-pressed={range === each.id}
              onClick={() => setRange(each.id)}
            >
              {each.label}
            </button>
          ))}
        </div>

        <h3>Weight</h3>
        {shownPoints.length === 0 ? (
          <p className="hint">
            {weights.length === 0
              ? 'No weigh-ins yet. Log one above, and the graph starts here.'
              : 'No weigh-ins in this stretch. Choose a longer one.'}
          </p>
        ) : (
          <WeightChart
            points={shownPoints}
            from={from}
            to={today}
            units={units}
            onRemove={onRemoveWeight}
          />
        )}

        <h3>Calories eaten</h3>
        {profile === null ? (
          <p className="hint">Set up your profile to see calories against your daily target.</p>
        ) : shownCalories.length === 0 ? (
          <p className="hint">
            No meals or foods logged in this stretch. Log them on the Menu and Today tabs.
          </p>
        ) : (
          <CaloriesChart
            days={shownCalories}
            from={from}
            to={today}
            target={calculateTargets(profile).calories}
          />
        )}
      </section>

      <section className="today-card" aria-labelledby="numbers-heading">
        <h2 id="numbers-heading">Your numbers</h2>
        <p className="hint">
          For the stretch chosen above (
          {RANGES.find((each) => each.id === range)!.label.toLowerCase()}
          ), over the finished days you logged food.
        </p>
        <TrendNumbers
          stats={stats}
          weight={weightStats(shownPoints)}
          units={units}
          hasProfile={profile !== null}
        />
      </section>
    </>
  )
}

function TrendNumbers({
  stats,
  weight,
  units,
  hasProfile,
}: {
  stats: NutritionStats | null
  weight: WeightStats | null
  units: Units
  hasProfile: boolean
}) {
  const amount = (value: number, unit: string) =>
    `${formatNumber(value)}${unit === 'mg' ? ' mg' : ' g'}`
  return (
    <>
      {weight && (
        <p className="trend-stat-line">
          <strong>Weight:</strong>{' '}
          {weight.changeKg === null
            ? `${weight.weighIns} weigh-in${weight.weighIns === 1 ? '' : 's'}`
            : `trend ${weight.changeKg <= 0 ? 'down' : 'up'} ${formatWeight(Math.abs(weight.changeKg), units)}`}
          , lowest {formatWeight(weight.lowestKg, units)}, highest{' '}
          {formatWeight(weight.highestKg, units)}
        </p>
      )}
      {!hasProfile ? (
        <p className="hint">Set up your profile to see your nutrition against your targets.</p>
      ) : stats === null ? (
        <p className="hint">
          No finished day with food logged in this stretch yet. Today counts once it is over.
        </p>
      ) : (
        <>
          <p className="trend-stat-line">
            <strong>Logging streak:</strong> {stats.streak} {stats.streak === 1 ? 'day' : 'days'} ·{' '}
            <strong>Days averaged:</strong> {stats.days}
          </p>
          <table className="trend-stats">
            <thead>
              <tr>
                <th scope="col">Daily average</th>
                <th scope="col">Target</th>
                <th scope="col">Days on target</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  Calories{' '}
                  <span className="trend-stat-value">{formatNumber(stats.calories.average)}</span>
                </th>
                <td>{formatNumber(stats.calories.target)}</td>
                <td>
                  {stats.calories.daysNear} of {stats.days}
                </td>
              </tr>
              {stats.nutrients.map((row) => (
                <tr key={row.key}>
                  <th scope="row">
                    {row.label === 'Sugar' ? 'Added sugar' : row.label}{' '}
                    <span className="trend-stat-value">{amount(row.average, row.unit)}</span>
                  </th>
                  <td>
                    {row.kind === 'limit' ? 'under ' : row.kind === 'goal' ? 'at least ' : 'about '}
                    {amount(row.target, row.unit)}
                  </td>
                  <td>
                    {row.daysOnTarget} of {stats.days}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {stats.weekdayCalories !== null && stats.weekendCalories !== null && (
            <p className="hint">
              Weekdays average {formatNumber(stats.weekdayCalories)} calories; weekends{' '}
              {formatNumber(stats.weekendCalories)}.
              {Math.abs(stats.weekendCalories - stats.weekdayCalories) > 300
                ? ' Weekends differ by more than 300, which can hide in a weekly average.'
                : ''}
            </p>
          )}
          <p className="field-hint">
            A goal counts at 90% of it; a limit when under it; carbs and fat within 15%; calories
            within 10%. Meals logged without their numbers count as 0, so averages can read low.
          </p>
        </>
      )}
    </>
  )
}

type WeighInFormProps = {
  today: string
  units: Units
  weights: WeightEntry[]
  onLog: (date: string, kg: number, details: WeighInDetails) => void
  onChangeUnits: (units: Units) => void
  profileFollows: boolean
}

function WeighInForm({
  today,
  units,
  weights,
  onLog,
  onChangeUnits,
  profileFollows,
}: WeighInFormProps) {
  const [date, setDate] = useState(today)
  const [time, setTime] = useState(timeNow)
  const [emptyStomach, setEmptyStomach] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<WeightEntry | null>(null)
  const existing = weights.find((entry) => entry.date === date)
  const unitLabel = units === 'imperial' ? 'lb' : 'kg'

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const kg = typedWeightKg(typed, units)
    if (kg === null || !isValidWeightKg(kg)) {
      setError(
        `Enter your weight in ${units === 'imperial' ? 'pounds' : 'kilograms'}, from ${weightRangeText(units)}.`,
      )
      return
    }
    if (date === '' || date > today) {
      setError('Choose today or an earlier day.')
      return
    }
    setError(null)
    setTyped('')
    setEmptyStomach(false)
    const details: WeighInDetails = { ...(time === '' ? {} : { time }), emptyStomach }
    onLog(date, kg, details)
    setSaved({ date, kg, ...details })
  }

  const trendKg = currentTrendKg(weights)

  return (
    <>
      <div className="field">
        <span className="field-label" id="weight-units-label">
          Units
        </span>
        <div className="segmented" role="group" aria-labelledby="weight-units-label">
          {(['imperial', 'metric'] as const).map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={units === each}
              onClick={() => onChangeUnits(each)}
            >
              {each === 'imperial' ? 'Pounds (lb)' : 'Kilograms (kg)'}
            </button>
          ))}
        </div>
      </div>
      <form className="profile-form weigh-in-form" onSubmit={handleSubmit} noValidate>
        <div className="macro-row">
          <label className="field">
            <span className="field-label">Weight ({unitLabel})</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={typed}
              placeholder={existing ? formatWeight(existing.kg, units).split(' ')[0] : undefined}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Time</span>
            <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">Day</span>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={emptyStomach}
            onChange={(event) => setEmptyStomach(event.target.checked)}
          />
          Before eating or drinking, after the bathroom
        </label>
        <span className="field-hint">
          Weighing in the morning that way lets days compare fairly. Without the tick, the weigh-in
          shows on the graph but stays out of your trend, since food and water can add a few pounds.
          {existing
            ? ` ${formatDay(date)} already has ${formatWeight(existing.kg, units)}${describeWeighIn(existing) ? ` (${describeWeighIn(existing)})` : ''}; saving replaces it.`
            : ''}
        </span>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit">Save weight</button>
      </form>
      {saved && (
        <p className="logged-note" role="status">
          Saved {formatWeight(saved.kg, units)} for{' '}
          {saved.date === today ? 'today' : formatDay(saved.date)}
          {describeWeighIn(saved) ? `, ${describeWeighIn(saved)}` : ''}.{' '}
          {saved.emptyStomach === false ? 'It shows on the graph but stays out of your trend.' : ''}
          {trendKg !== null &&
            saved.emptyStomach !== false &&
            `Your trend weight is ${formatWeight(trendKg, units)}${profileFollows ? ', and your profile now uses it for your targets.' : '.'}`}
        </p>
      )}
      {!saved && trendKg !== null && (
        <p className="hint">
          Trend weight: {formatWeight(trendKg, units)}
          {profileFollows ? '. Your profile uses it for your targets.' : '.'}
        </p>
      )}
    </>
  )
}

type VerdictProps = {
  profile: Profile | null
  today: string
  units: Units
  weights: WeightEntry[]
  loggedCalories: number[]
  onUseMaintenance: (calories: number) => boolean
}

function Verdict({
  profile,
  today,
  units,
  weights,
  loggedCalories,
  onUseMaintenance,
}: VerdictProps) {
  const [savedMaintenance, setSavedMaintenance] = useState<boolean | null>(null)
  const change = weeklyChange(weights, today)

  if (change.kind === 'notEnough') {
    const moreWeighIns = Math.max(0, MIN_WEIGH_INS - change.weighIns)
    const moreDays = Math.max(0, MIN_SPAN_DAYS - change.spanDays)
    return (
      <p className="hint">
        Daily weight swings a pound or two with water and salt, so the app judges from the trend
        over the last 4 weeks. It needs at least {MIN_WEIGH_INS} weigh-ins over {MIN_SPAN_DAYS} days
        {change.weighIns > 0
          ? `: ${[
              moreWeighIns > 0
                ? `${moreWeighIns} more ${moreWeighIns === 1 ? 'weigh-in' : 'weigh-ins'}`
                : null,
              moreDays > 0 ? `${moreDays} more ${moreDays === 1 ? 'day' : 'days'}` : null,
            ]
              .filter(Boolean)
              .join(' and ')} to go.`
          : '. Log your weight most mornings to start.'}
      </p>
    )
  }

  const rate = formatWeeklyChange(change.kgPerWeek, units)
  const opening = `Over the last ${change.spanDays} days your weight is changing ${rate}.`
  if (profile === null) {
    return <p>{opening} Set up your profile to compare it with your goal.</p>
  }

  const check = checkWeight(profile, change, loggedCalories)
  const targets = calculateTargets(profile)
  const goalText =
    check.goalKgPerWeek === 0
      ? `holding steady (within ${formatWeight(check.allowedKgPerWeek, units)} a week either way)`
      : formatWeeklyChange(check.goalKgPerWeek, units)
  const steps = formatNumber(Math.abs(check.calorieChange))

  return (
    <>
      <p className={`trend-verdict is-${check.status === 'onTrack' ? 'good' : 'off'}`}>
        <strong>
          {check.status === 'onTrack'
            ? 'On track.'
            : check.status === 'eatingTooLittle'
              ? 'You may be eating too little.'
              : 'You may be eating too much.'}
        </strong>{' '}
        {opening} Your goal is {goalText}.{' '}
        {check.status === 'onTrack'
          ? 'Keep eating as planned.'
          : check.status === 'eatingTooLittle'
            ? `Try about ${steps} more calories a day, then check back in a week or two.`
            : `Try about ${steps} fewer calories a day, then check back in a week or two.`}
      </p>
      {check.targetKgPerWeek !== null && (
        <p className="hint">
          Your daily target, {formatNumber(targets.calories)} calories, is{' '}
          {formatNumber(Math.abs(targets.calories - targets.maintenanceCalories))}{' '}
          {targets.calories < targets.maintenanceCalories ? 'under' : 'over'} your maintenance of{' '}
          {formatNumber(targets.maintenanceCalories)}, so eating exactly to plan changes your weight
          about {formatWeeklyChange(check.targetKgPerWeek, units)}. It comes from the pace in your
          profile.
        </p>
      )}
      {check.fromLoggedFood && (
        <p className="hint">
          On the {loggedCalories.length} days you logged food, you averaged{' '}
          {formatNumber(
            loggedCalories.reduce((sum, each) => sum + each, 0) / loggedCalories.length,
          )}{' '}
          calories a day; your target is {formatNumber(targets.calories)}.
        </p>
      )}
      {change.spanDays < SETTLED_SPAN_DAYS && (
        <p className="hint">
          The first weeks of a change move water as well as fat, so this firms up after 3 weeks.
        </p>
      )}
      {check.suggestMaintenance && savedMaintenance !== true && (
        <div className="trend-maintenance">
          <p>
            From how your weight moved
            {check.fromLoggedFood
              ? ' and what you logged'
              : ', assuming you ate about your target (log your meals to make this sharper)'}
            , your maintenance looks like about {formatNumber(check.estimatedMaintenance)} calories
            a day. The app now uses {formatNumber(targets.maintenanceCalories)}.
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => setSavedMaintenance(onUseMaintenance(check.estimatedMaintenance))}
          >
            Use {formatNumber(check.estimatedMaintenance)} as my maintenance
          </button>
          {savedMaintenance === false && (
            <p className="field-error" role="alert">
              It couldn’t be saved: this browser refused storage. Private browsing can do this.
            </p>
          )}
        </div>
      )}
      {savedMaintenance === true && (
        <p className="logged-note" role="status">
          Saved. Your maintenance is now {formatNumber(targets.maintenanceCalories)} calories and
          your daily target {formatNumber(targets.calories)}. You can change it in Profile, About
          you, “Your maintenance calories”.
        </p>
      )}
    </>
  )
}
