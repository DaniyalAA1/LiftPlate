import { useState } from 'react'
import { DINING_HALLS, findHall } from '../diningHalls.ts'
import { Buddy } from '../fun/Buddy.tsx'
import type { Profile } from '../profile/profileTypes.ts'
import {
  formatAmount,
  leftText,
  nutrientRows,
  type Nutrients,
  type NutrientRow,
} from '../tracker/nutrients.ts'
import { MoreNutrientList } from '../tracker/FoodLabel.tsx'
import { snackAllowance, snackToClose, type SnackSuggestion } from '../tracker/snacks.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import type { SavedFood } from '../tracker/savedFoods.ts'
import { PlateParts } from './SuggestedPlate.tsx'
import { WeekCalendar, WeekScorecard } from './WeekGlance.tsx'
import { useWeekPlan, type WeekPlanState } from './useWeekPlan.ts'
import {
  mainOf,
  mealKey,
  WEEK_PLAN_DAYS,
  type WeekChoice,
  type WeekPlanDay,
  type WeekPlanMeal,
} from './weekPlan.ts'
import { dayCardId, weekScore, weekVerdict } from './weekScore.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')
const count = (amount: number, one: string, many: string) =>
  `${amount} ${amount === 1 ? one : many}`
const hallName = (hallId: string) => findHall(hallId)?.shortName ?? 'this hall'

/** "Monday, Dec 14" from a YYYY-MM-DD date. */
function dayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

type WeekPlanViewProps = {
  hallId: string
  profile: Profile | null
  onOpenProfile: () => void
}

/** The week ahead: a plate for each usual meal, each day, and what the week adds up to. */
export function WeekPlanView({ hallId, profile, onOpenProfile }: WeekPlanViewProps) {
  if (profile === null || profile.mealsEaten.length === 0) {
    return (
      <section className="plate-card" aria-labelledby="week-plan-heading">
        <Buddy kind="burger" />
        <h2 id="week-plan-heading">Your week</h2>
        <p className="hint">
          {profile === null
            ? 'Set up your profile to get a plate picked for every meal this week.'
            : 'Choose the meals you usually eat in your profile, and each gets a plate here.'}
        </p>
        <button type="button" className="primary-button" onClick={onOpenProfile}>
          {profile === null ? 'Set up my profile' : 'Open my profile'}
        </button>
      </section>
    )
  }
  return <WeekPlanDays hallId={hallId} profile={profile} />
}

function WeekPlanDays({ hallId, profile }: { hallId: string; profile: Profile }) {
  const plan = useWeekPlan(hallId, profile)
  const savedFoods = useFoodLog().saved
  const { days } = plan
  const hasMenu = (day: WeekPlanDay) => day.meals.some((meal) => meal.status !== 'noMenu')
  const withMenus = days.filter(hasMenu)
  const waiting = days.length - withMenus.length
  // Today is open unless its meals are all behind the student; then tomorrow is.
  const openDate = withMenus.find((day) =>
    day.meals.some((meal) => meal.status !== 'eaten' && meal.status !== 'over'),
  )?.date

  return (
    <>
      <section className="plate-card" aria-labelledby="week-plan-heading">
        <Buddy kind="burger" />
        <h2 id="week-plan-heading">Your week at {hallName(hallId)}</h2>
        {plan.failedMenus > 0 && (
          <div role="alert">
            <p className="hint">
              Couldn't download {count(plan.failedMenus, 'menu', 'menus')}. Check your connection.
            </p>
            <button type="button" onClick={plan.retry}>
              Try again
            </button>
          </div>
        )}
        {plan.loading || days.length < WEEK_PLAN_DAYS ? (
          <p className="hint" role="status">
            {plan.loading ? 'Getting the menus…' : 'Planning your week…'}
          </p>
        ) : (
          <WeekSummary
            days={days}
            today={plan.today}
            profile={profile}
            waiting={waiting}
            failedMenus={plan.failedMenus}
          />
        )}
      </section>
      {withMenus.map((day) => (
        <DayCard
          key={`${day.date}${day.date === openDate ? ' open' : ''}`}
          day={day}
          plan={plan}
          usualHallId={hallId}
          startsOpen={day.date === openDate}
          snack={daySnack(profile, day, savedFoods)}
        />
      ))}
    </>
  )
}

/** Calories a day keeps for usual snacks (only when the profile asks for room), less any logged. */
function snackRoom(profile: Profile, day: WeekPlanDay): number {
  return Math.max(0, snackAllowance(profile.snacking, day.targets.calories) - day.foodCalories)
}

/** A snack for a full day whose meals can't reach its protein or calories; else null. */
function daySnack(
  profile: Profile,
  day: WeekPlanDay,
  savedFoods: SavedFood[],
): SnackSuggestion | null {
  if (!day.complete) return null
  const calorieTarget = day.targets.calories - snackRoom(profile, day)
  return snackToClose(
    profile,
    {
      proteinGrams: day.targets.proteinGrams - day.nutrients.proteinGrams,
      calories: calorieTarget - day.calories,
    },
    calorieTarget,
    savedFoods,
  )
}

/**
 * The whole week on one screen: a calendar of the meals, then every number the full days
 * add up to against the week's goals, and which days are still waiting for a menu.
 */
function WeekSummary({
  days,
  today,
  profile,
  waiting,
  failedMenus,
}: {
  days: WeekPlanDay[]
  today: string
  profile: Profile
  waiting: number
  failedMenus: number
}) {
  const savedFoods = useFoodLog().saved
  const complete = days.filter((day) => day.complete)
  const rows = weekScore(complete, (day) => snackRoom(profile, day))
  const snackDays = complete.filter((day) => daySnack(profile, day, savedFoods) !== null)
  const redMeat = days.reduce((sum, day) => sum + day.redMeatMeals, 0)
  const treats = days.reduce((sum, day) => sum + day.treats, 0)
  return (
    <>
      <WeekCalendar days={days} rows={rows} today={today} />
      {complete.length > 0 ? (
        <>
          <h3 className="week-score-heading">If you follow this plan</h3>
          <p>
            <strong>{weekVerdict(rows)}</strong>{' '}
            {complete.length === days.length
              ? 'All 7 days are counted.'
              : `Counts the ${count(complete.length, 'day', 'days')} with every meal planned.`}
          </p>
          <WeekScorecard rows={rows} />
          {snackDays.length > 0 && (
            <p className="snack-suggestion" role="note">
              Meals alone can't reach your goals on{' '}
              {snackDays
                .map((day) => (day.date === today ? 'today' : dayLabel(day.date).split(',')[0]))
                .join(', ')}
              . Open the day for a snack that closes it.
            </p>
          )}
          <p className="hint">
            Tap a goal for each day's amount. Each dot is a day: green hit, yellow close, red
            missed. The meals aim at the whole day; snacks you haven't logged are not counted.
          </p>
        </>
      ) : (
        <p className="hint">No day has every meal planned yet, so there is no week to add up.</p>
      )}
      {(redMeat > 0 || treats > 0) && (
        <p className="hint">
          This week: {count(redMeat, 'red-meat meal', 'red-meat meals')}
          {treats > 0 && ` and ${count(treats, 'treat', 'treats')}`}, within your profile's limits.
        </p>
      )}
      {waiting > 0 && failedMenus === 0 && (
        <p className="hint">
          {waiting === days.length
            ? 'No menus are posted for this week yet. The university may be on break.'
            : `${count(waiting, 'day has', 'days have')} no menu yet. Each shows up here once the university posts it.`}
        </p>
      )}
    </>
  )
}

function NutrientList({ eaten, rows }: { eaten: Nutrients; rows: NutrientRow[] }) {
  return (
    <ul className="day-after-list">
      {rows.map((row) => (
        <li
          key={row.key}
          className={
            row.kind !== 'goal' && eaten[row.key] > row.target ? 'nutrient-over' : undefined
          }
        >
          <span>
            <strong>{row.label}</strong> {formatAmount(row.key, eaten[row.key])} of{' '}
            {formatAmount(row.key, row.target)}
          </span>
          <span className="nutrient-left">{leftText(row, eaten[row.key])}</span>
        </li>
      ))}
    </ul>
  )
}

/** "2,080 cal · 134 g protein · 42 g fiber", and which meals the numbers leave out. */
function daySummary(day: WeekPlanDay): string {
  const missing = day.meals
    .filter((meal) => meal.status !== 'eaten' && meal.status !== 'planned')
    .map((meal) => `no ${meal.mealName.toLowerCase()}`)
  const numbers =
    day.calories > 0
      ? [
          `${formatNumber(day.calories)} cal`,
          `${formatNumber(day.nutrients.proteinGrams)} g protein`,
          `${formatNumber(day.nutrients.fiberGrams)} g fiber`,
        ]
      : []
  return [...numbers, ...missing].join(' · ')
}

function DayCard({
  day,
  plan,
  usualHallId,
  startsOpen,
  snack,
}: {
  day: WeekPlanDay
  plan: WeekPlanState
  usualHallId: string
  startsOpen: boolean
  /** What closes the day when its meals can't, or null when they reach its goals. */
  snack: SnackSuggestion | null
}) {
  const isToday = day.date === plan.today
  return (
    <details id={dayCardId(day.date)} className="today-card week-plan-day" open={startsOpen}>
      <summary>
        <span className="week-plan-date">{isToday ? 'Today' : dayLabel(day.date)}</span>
        <span className="week-plan-summary">{daySummary(day)}</span>
      </summary>
      {day.meals.map((meal) => (
        <MealPlan
          key={meal.mealName}
          meal={meal}
          usualHallId={usualHallId}
          choice={plan.choices[mealKey(day.date, meal.mealName)] ?? {}}
          onChoose={(choice) => plan.choose(day.date, meal.mealName, choice)}
        />
      ))}
      {snack && (
        <p className="snack-suggestion" role="note">
          {snack.text}
        </p>
      )}
      {day.calories > 0 && (
        <details className="how-calculated">
          <summary>The day's numbers</summary>
          <p className="split-total">
            <strong>{formatNumber(day.calories)}</strong> of {formatNumber(day.targets.calories)}{' '}
            calories
            {!day.complete && '. Not every meal is planned here, so the day is not complete'}.
          </p>
          <NutrientList eaten={day.nutrients} rows={nutrientRows(day.targets)} />
          {day.more.more && <MoreNutrientList info={day.more} />}
        </details>
      )}
    </details>
  )
}

function statusText(meal: WeekPlanMeal, usualHallId: string): string | null {
  switch (meal.status) {
    case 'eaten':
      return meal.meal.dishes.map((dish) => dish.name).join(', ')
    case 'over':
      return 'Over for today, and nothing was logged.'
    case 'skipped':
      return 'Not eating at a dining hall. This meal is left out of the day.'
    case 'noMenu':
      return `${hallName(meal.hallId)}'s menu isn't posted yet.`
    case 'notServed':
      return `${hallName(meal.hallId)} isn't serving ${meal.mealName.toLowerCase()} this day.${
        meal.hallId === usualHallId ? ' Another hall might be.' : ''
      }`
    case 'noPlate':
      return `No plate at ${hallName(meal.hallId)} fits your calories and restrictions.`
    case 'planned':
      return null
  }
}

function MealPlan({
  meal,
  usualHallId,
  choice,
  onChoose,
}: {
  meal: WeekPlanMeal
  usualHallId: string
  choice: WeekChoice
  onChoose: (choice: WeekChoice | null) => void
}) {
  const [changing, setChanging] = useState(false)
  const text = statusText(meal, usualHallId)
  const canChange = meal.status !== 'eaten' && meal.status !== 'over'
  const elsewhere = canChange && meal.hallId !== usualHallId
  return (
    <section className="week-plan-meal" aria-label={meal.mealName}>
      <div className="week-plan-meal-heading">
        <h3>
          {meal.mealName}
          {meal.status === 'eaten' && <span className="plate-option-tag">Eaten</span>}
          {elsewhere && <span className="plate-option-tag">{hallName(meal.hallId)}</span>}
        </h3>
        {canChange && (
          <button
            type="button"
            className="small-button"
            aria-expanded={changing}
            aria-label={`${changing ? 'Done changing' : 'Change'} ${meal.mealName.toLowerCase()}`}
            onClick={() => setChanging(!changing)}
          >
            {changing ? 'Done' : 'Change'}
          </button>
        )}
      </div>
      {changing && canChange && (
        <ChangeMeal meal={meal} usualHallId={usualHallId} choice={choice} onChoose={onChoose} />
      )}
      {text && <p className="hint">{text}</p>}
      {meal.status === 'planned' && (
        <>
          <PlateParts plate={meal.plate} toGo={false} />
          <p className="hint">
            {formatNumber(meal.plate.totals.calories)} cal ·{' '}
            {formatNumber(meal.plate.totals.proteinGrams)} g protein ·{' '}
            {formatNumber(meal.plate.totals.fiberGrams)} g fiber ·{' '}
            {formatNumber(meal.plate.totals.sodiumMilligrams)} mg sodium
          </p>
        </>
      )}
    </section>
  )
}

/** Pick another of the meal's plates, another hall, or not eating it at a hall at all. */
function ChangeMeal({
  meal,
  usualHallId,
  choice,
  onChoose,
}: {
  meal: WeekPlanMeal
  usualHallId: string
  choice: WeekChoice
  onChoose: (choice: WeekChoice | null) => void
}) {
  const hallId = choice.hallId ?? usualHallId
  const changed = Object.keys(choice).length > 0
  return (
    <div className="week-plan-change">
      {meal.status === 'planned' && meal.options.length > 1 && (
        <div className="field">
          <span className="field-label">Build it around</span>
          <div className="week-plan-options" role="group" aria-label="Main dish">
            {meal.options.map((plate) => (
              <button
                key={mainOf(plate)}
                type="button"
                aria-pressed={plate === meal.plate}
                onClick={() => onChoose({ ...choice, main: mainOf(plate) })}
              >
                <span>{mainOf(plate)}</span>
                <span className="week-plan-option-numbers">
                  {formatNumber(plate.totals.proteinGrams)} g protein ·{' '}
                  {formatNumber(plate.totals.calories)} cal
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <span className="field-label">Where</span>
        <div className="meal-tabs" role="group" aria-label="Dining hall">
          {DINING_HALLS.map((hall) => (
            <button
              key={hall.id}
              type="button"
              aria-pressed={!choice.skip && hall.id === hallId}
              // A new hall has its own dishes, so the picked plate no longer applies.
              onClick={() => onChoose(hall.id === usualHallId ? null : { hallId: hall.id })}
            >
              {hall.shortName}
            </button>
          ))}
        </div>
      </div>
      <div className="button-row">
        {!choice.skip && (
          <button type="button" onClick={() => onChoose({ ...choice, skip: true })}>
            Not eating here
          </button>
        )}
        {changed && (
          <button type="button" onClick={() => onChoose(null)}>
            Back to the suggestion
          </button>
        )}
      </div>
    </div>
  )
}
