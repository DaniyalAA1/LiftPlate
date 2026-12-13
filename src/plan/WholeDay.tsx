import { Buddy } from '../fun/Buddy.tsx'
import { useLikes } from '../likes/likesContext.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { snackKind } from '../tracker/snacks.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { PlateParts, Total } from './SuggestedPlate.tsx'
import { MAX_SNACKS_PER_DAY, planWholeDay, type WholeDay, type WholeDayMeal } from './wholeDay.ts'

// Closer than this to the day's target counts as on target.
const ON_TARGET_CALORIES = 50

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

type WholeDayPlanProps = {
  menu: HallDayMenu
  profile: Profile
  snacksPerDay: number
  onChangeSnacks: (count: number) => void
  /** Opens one meal's tab, to see all of its plates. */
  onOpenMeal: (mealName: string) => void
}

/** "About 120 under your 2,930 target", or on target. */
function dayVerdict(day: WholeDay): string {
  const difference = day.totals.calories - day.targets.calories
  const target = formatNumber(day.targets.calories)
  if (Math.abs(difference) < ON_TARGET_CALORIES) return `Right on your ${target} calorie target.`
  const overOrUnder = difference > 0 ? 'over' : 'under'
  return `About ${formatNumber(Math.abs(difference))} calories ${overOrUnder} your ${target} target.`
}

function MealRow({ meal, onOpenMeal }: { meal: WholeDayMeal; onOpenMeal: (name: string) => void }) {
  const headingId = `whole-day-${meal.mealName.toLowerCase()}`
  const name = meal.mealName.toLowerCase()
  return (
    <article className="plate-option" aria-labelledby={headingId}>
      <h3 id={headingId}>
        {meal.mealName}
        {meal.status === 'planned' && <span className="plate-option-tag">Best fit</span>}
        {meal.status === 'eaten' && <span className="plate-option-tag">Eaten</span>}
      </h3>
      {meal.status === 'planned' && (
        <>
          <PlateParts plate={meal.plate} toGo={false} />
          <p className="hint">
            {formatNumber(meal.plate.totals.calories)} cal ·{' '}
            {formatNumber(meal.plate.totals.proteinGrams)} g protein
          </p>
        </>
      )}
      {meal.status === 'eaten' && (
        <p className="hint">
          {meal.dishes.join(', ')} ({formatNumber(meal.calories)} cal)
        </p>
      )}
      {meal.status === 'noPlate' && (
        <p className="hint">No plate fits your calories and restrictions at {name} today.</p>
      )}
      {meal.status === 'notServed' && <p className="hint">This hall isn't serving {name} today.</p>}
      {(meal.status === 'planned' || meal.status === 'noPlate') && (
        <button type="button" className="link-button" onClick={() => onOpenMeal(meal.mealName)}>
          See all {name} options
        </button>
      )}
    </article>
  )
}

function SnackCounter({
  day,
  profile,
  onChange,
}: {
  day: WholeDay
  profile: Profile
  onChange: (count: number) => void
}) {
  const { count, calories, caloriesEach } = day.snacks
  const kinds = profile.snacking.usual.map((value) => snackKind(value).label.toLowerCase())
  const which = kinds.length > 0 ? ` (${kinds.join(', ')})` : ''
  let note: string
  if (count === 0) note = 'No snacks: all of your calories go to your meals.'
  else if (calories === 0) note = 'Your snacks so far today already use this room.'
  else
    note = `About ${formatNumber(calories)} calories set aside, each snack about ${formatNumber(caloriesEach)}${which}. Your plates shrink to make room.`
  return (
    <div className="plate-option snack-counter">
      <h3 id="whole-day-snacks">Snacks</h3>
      <div className="stepper" role="group" aria-labelledby="whole-day-snacks">
        <button
          type="button"
          aria-label="Fewer snacks"
          disabled={count <= 0}
          onClick={() => onChange(count - 1)}
        >
          −
        </button>
        <output aria-live="polite" aria-label="Snacks today">
          {count}
        </output>
        <button
          type="button"
          aria-label="More snacks"
          disabled={count >= MAX_SNACKS_PER_DAY}
          onClick={() => onChange(count + 1)}
        >
          +
        </button>
      </div>
      <p className="hint">{note}</p>
    </div>
  )
}

/** The best plate for each meal the student eats, their snacks, and the day's totals. */
export function WholeDayPlan({
  menu,
  profile,
  snacksPerDay,
  onChangeSnacks,
  onOpenMeal,
}: WholeDayPlanProps) {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  const day = planWholeDay({
    menu,
    profile,
    likesData: likes.data,
    likesModel: likes.model,
    foods: foodLog.entries,
    workouts: workoutLog.entries,
    snacksPerDay,
  })
  const { totals, targets } = day
  return (
    <section className="plate-card" aria-labelledby="whole-day-heading">
      <Buddy kind="burger" />
      <h2 id="whole-day-heading">Your whole day</h2>
      <p className="hint">
        The best plate for each meal you eat at {menu.hall} today, plus your snacks, added up.
      </p>
      {day.meals.map((meal) => (
        <MealRow key={meal.mealName} meal={meal} onOpenMeal={onOpenMeal} />
      ))}
      <SnackCounter day={day} profile={profile} onChange={onChangeSnacks} />
      {day.loggedFoodCalories > 0 && (
        <p className="hint">
          Also counted: {formatNumber(day.loggedFoodCalories)} calories of food logged today.
        </p>
      )}
      <h3>Day total</h3>
      <p className="day-verdict">{dayVerdict(day)}</p>
      <dl className="target-grid">
        <Total
          label="Calories"
          amount={totals.calories}
          goal={`of ${formatNumber(targets.calories)}`}
          unit=""
        />
        <Total
          label="Protein"
          amount={totals.proteinGrams}
          goal={`goal ${formatNumber(targets.proteinGrams)} g`}
          unit=" g"
        />
        <Total
          label="Carbs"
          amount={totals.carbGrams}
          goal={`goal ${formatNumber(targets.carbGrams)} g`}
          unit=" g"
        />
        <Total
          label="Fat"
          amount={totals.fatGrams}
          goal={`goal ${formatNumber(targets.fatGrams)} g`}
          unit=" g"
        />
        <Total
          label="Fiber"
          amount={totals.fiberGrams}
          goal={`goal ${formatNumber(targets.fiberGrams)} g`}
          unit=" g"
        />
        <Total
          label="Sodium"
          amount={totals.sodiumMilligrams}
          goal={`aim under ${formatNumber(targets.sodiumGoalMilligrams)} mg`}
          unit=" mg"
        />
      </dl>
      {!day.everyNutrientCounted && (
        <p className="hint">
          Snacks, logged foods, and meals already eaten add their calories (and protein when known),
          so the other numbers count only the plates still to come.
        </p>
      )}
      <p className="hint">
        The snack count is for today and changes the plates on the meal tabs too. Your usual routine
        is in Profile.
      </p>
    </section>
  )
}
