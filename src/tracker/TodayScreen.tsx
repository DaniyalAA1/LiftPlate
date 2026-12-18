import { Buddy } from '../fun/Buddy.tsx'
import { useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import { addDays } from '../menuFiles.ts'
import { useCampusDate } from '../useCampusDate.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { calculateTargets } from '../profile/targets.ts'
import {
  EMPTY_FOOD_FORM,
  foodsAgain,
  foodsOn,
  QUICK_SIZES,
  recentFoods,
  type FoodEntry,
  type NewFood,
} from './foodLog.ts'
import { useFoodLog } from './foodLogContext.ts'
import { dayPlan } from './dayPlan.ts'
import { DayNutrients } from './DayNutrients.tsx'
import { FoodFinder } from '../foods/FoodFinder.tsx'
import { typicalFood } from '../foods/typicalFoods.ts'
import { addMore } from './moreNutrients.ts'
import { FoodNumbersForm } from './FoodForm.tsx'
import { DaySplit, FoodRow } from './DaySplit.tsx'
import { adjustStyleLabel } from './mealAdjustment.ts'
import { WeekView } from './WeekView.tsx'
import { ScanBarcode } from './ScanBarcode.tsx'
import { WorkoutsCard } from './WorkoutsCard.tsx'
import { MySnacks, SaveToMySnacks } from './MySnacks.tsx'
import { useWorkoutLog } from './workoutLogContext.ts'
import { targetsForDay, workoutBonus } from './workouts.ts'
import {
  plannedSnacksPerDay,
  routineNote,
  snackAllowance,
  snackKind,
  usualSnackFood,
  type SnackKind,
} from './snacks.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

type TodayScreenProps = {
  profile: Profile | null
  onOpenMenu: () => void
}

/** Everything eaten today, against the day's targets, and a quick way to add snacks. */
export function TodayScreen({ profile, onOpenMenu }: TodayScreenProps) {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  const today = useCampusDate()
  const [justAdded, setJustAdded] = useState<FoodEntry[]>([])
  const [enteringNumbers, setEnteringNumbers] = useState(false)
  const [view, setView] = useState<'today' | 'week'>('today')

  const meals = likes.data.meals.filter((meal) => meal.date === today)
  const foods = foodsOn(foodLog.entries, today)
  // Only a student who has trouble eating enough has room set aside for usual snacks;
  // for everyone else a snack is extra, and the next plate makes room for it.
  const snacksPlannedFor =
    profile !== null && snackAllowance(profile.snacking, calculateTargets(profile).calories) > 0
  // Offered until something is logged today, so a second tap cannot double it.
  const yesterdaysFoods =
    foods.length === 0 ? foodsAgain(foodLog.entries, addDays(today, -1), today) : []
  const eatenCalories =
    meals.reduce((sum, meal) => sum + (meal.calories ?? 0), 0) +
    foods.reduce((sum, food) => sum + food.calories, 0)
  // Today's workouts add calories back, as much as the profile says.
  const dayTargets = profile === null ? null : targetsForDay(profile, workoutLog.entries, today)
  const targetCalories = dayTargets === null ? null : dayTargets.calories
  const workoutCalories =
    profile === null ? null : workoutBonus(workoutLog.entries, today, profile.workoutCalories)

  const plan =
    profile === null
      ? null
      : dayPlan(profile, {
          date: today,
          loggedMeals: likes.data.meals,
          foods: foodLog.entries,
          workouts: workoutLog.entries,
        })

  function add(food: NewFood) {
    setJustAdded([foodLog.add({ ...food, date: today })])
  }

  function undo() {
    foodLog.removeAll(justAdded.map((entry) => entry.id))
    setJustAdded([])
  }

  const viewSwitch = (
    <nav className="segmented today-view-switch" aria-label="Show">
      <button type="button" aria-pressed={view === 'today'} onClick={() => setView('today')}>
        Today
      </button>
      <button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>
        This week
      </button>
    </nav>
  )

  if (view === 'week') {
    return (
      <>
        {viewSwitch}
        <WeekView profile={profile} today={today} />
      </>
    )
  }

  return (
    <>
      {viewSwitch}
      <section className="today-card" aria-labelledby="today-heading">
        <Buddy kind="egg" />
        <h2 id="today-heading">Today</h2>
        <p className="today-total">
          <span className="today-number">{formatNumber(eatenCalories)}</span>
          {targetCalories === null
            ? ' calories eaten'
            : ` of ${formatNumber(targetCalories)} calories`}
        </p>
        {targetCalories !== null && (
          <div
            className="today-bar"
            role="progressbar"
            aria-label="Calories eaten today"
            aria-valuemin={0}
            aria-valuemax={Math.round(targetCalories)}
            aria-valuenow={Math.round(eatenCalories)}
          >
            <span style={{ width: `${Math.min(100, (eatenCalories / targetCalories) * 100)}%` }} />
          </div>
        )}
        {targetCalories === null && (
          <p className="hint">Set up your profile to see this against your daily target.</p>
        )}
        {workoutCalories !== null && workoutCalories.burned > 0 && (
          <p className="hint workout-note">
            {workoutCalories.added === 0
              ? `Your workouts burned about ${formatNumber(workoutCalories.burned)} calories. Your target stays the same, as set in your profile.`
              : `Includes ${formatNumber(workoutCalories.added)} calories back from today's workouts${
                  workoutCalories.added < workoutCalories.burned
                    ? ` (half of the ${formatNumber(workoutCalories.burned)} burned, as set in your profile)`
                    : ''
                }.`}
          </p>
        )}

        {plan && dayTargets && (
          <DayNutrients
            eaten={plan.eatenNutrients}
            targets={dayTargets}
            missingDetails={plan.missingDetails}
            more={addMore([...meals, ...foods])}
          />
        )}
        {plan && profile ? (
          <DaySplit
            plan={plan}
            adjustStyleLabel={adjustStyleLabel(profile.adjustAfterEating)}
            onRemoveFood={foodLog.remove}
          />
        ) : meals.length === 0 && foods.length === 0 ? (
          <p className="hint">
            Nothing logged yet today. Tap “I'm eating this” on a plate in the Menu, or add a snack
            below.
          </p>
        ) : (
          <ul className="eaten-list">
            {meals.map((meal) => (
              <li key={meal.id}>
                <span className="eaten-name">
                  {meal.mealName}: {meal.dishes.map((dish) => dish.name).join(', ')}
                </span>
                <span className="eaten-calories">
                  {meal.calories === undefined ? '—' : `${formatNumber(meal.calories)} cal`}
                </span>
              </li>
            ))}
            {foods.map((food) => (
              <FoodRow key={food.id} food={food} onRemove={foodLog.remove} />
            ))}
          </ul>
        )}
        <button type="button" onClick={onOpenMenu}>
          See today's suggested plate
        </button>
      </section>

      <WorkoutsCard profile={profile} today={today} />

      {profile && (
        <UsualSnacks
          profile={profile}
          eatenToday={foods.filter((food) => food.usualSnack).length}
          onAdd={(kind) => add(usualSnackFood(kind, today))}
        />
      )}

      <section className="today-card" aria-labelledby="add-food-heading">
        <h2 id="add-food-heading">Add a snack or food</h2>
        {justAdded.length > 0 && (
          <div className="logged-note" role="status">
            <p>
              Added {justAdded.length === 1 ? justAdded[0].name : `${justAdded.length} foods`} (
              {formatNumber(justAdded.reduce((sum, food) => sum + food.calories, 0))} calories).{' '}
              {snacksPlannedFor && justAdded.every((food) => food.usualSnack)
                ? 'It was already planned for, so your meals stay the same.'
                : 'Your next plate takes it into account.'}
            </p>
            <div className="logged-actions">
              <button type="button" className="small-button" onClick={undo}>
                Undo
              </button>
              {justAdded.length === 1 &&
                !justAdded[0].usualSnack &&
                !QUICK_SIZES.some((size) => size.name === justAdded[0].name) && (
                  <SaveToMySnacks food={justAdded[0]} />
                )}
            </div>
          </div>
        )}
        <MySnacks today={today} onAdd={add} />
        <FoodFinder date={today} onAdd={add} />
        <p className="hint">
          No time? Tap the closest size, and typical nutrition for it is logged.
        </p>
        <div className="quick-sizes">
          {QUICK_SIZES.map((size) => (
            <button
              key={size.name}
              type="button"
              onClick={() => add(typicalFood(size.name, size.name, size.calories, today))}
            >
              <span className="quick-size-name">{size.name}</span>
              <span className="quick-size-detail">
                about {size.calories} cal · {size.example}
              </span>
            </button>
          ))}
        </div>
        <p className="hint">Packaged food? Scan it for its exact label numbers.</p>
        <ScanBarcode date={today} onAdd={add} onEnterByHand={() => setEnteringNumbers(true)} />
        <RecentFoods foods={recentFoods(foodLog.entries)} onAdd={add} />
        {yesterdaysFoods.length > 0 && (
          <div className="field">
            <button type="button" onClick={() => setJustAdded(foodLog.addAll(yesterdaysFoods))}>
              Copy yesterday’s food ({yesterdaysFoods.length}{' '}
              {yesterdaysFoods.length === 1 ? 'item' : 'items'},{' '}
              {formatNumber(yesterdaysFoods.reduce((sum, food) => sum + food.calories, 0))} cal)
            </button>
          </div>
        )}
        <FoodDetailsForm
          date={today}
          onAdd={add}
          open={enteringNumbers}
          onOpenChange={setEnteringNumbers}
        />
      </section>
    </>
  )
}

/** One-tap buttons for the student's usual snacks, with a line about their routine. */
function UsualSnacks({
  profile,
  eatenToday,
  onAdd,
}: {
  profile: Profile
  eatenToday: number
  onAdd: (kind: SnackKind) => void
}) {
  const routine = profile.snacking
  if (routine.usual.length === 0) return null
  const allowance = snackAllowance(routine, calculateTargets(profile).calories)
  const note = routineNote(routine, allowance, profile.conditions)
  const planned = plannedSnacksPerDay(routine)
  return (
    <section className="today-card" aria-labelledby="usual-snacks-heading">
      <h2 id="usual-snacks-heading">Your usual snacks</h2>
      {note && <p className="hint">{note}</p>}
      {routine.feeling === 'structure' && planned > 0 && (
        <p className="snack-count">
          Planned snacks today: {Math.min(eatenToday, planned)} of {planned}
        </p>
      )}
      <div className="recent-foods">
        {routine.usual.map((value) => {
          const kind = snackKind(value)
          return (
            <button key={value} type="button" onClick={() => onAdd(value)}>
              Had my usual: {kind.label} · about {kind.calories} cal
            </button>
          )
        })}
      </div>
    </section>
  )
}

function RecentFoods({ foods, onAdd }: { foods: NewFood[]; onAdd: (food: NewFood) => void }) {
  if (foods.length === 0) return null
  return (
    <div className="field">
      <span className="field-label">Again</span>
      <div className="recent-foods">
        {foods.map((food) => (
          <button
            key={food.name}
            type="button"
            className="small-button"
            onClick={() => onAdd(food)}
          >
            {food.name} · {formatNumber(food.calories)} cal
          </button>
        ))}
      </div>
    </div>
  )
}

/** For a student who knows the numbers; folded away so the quick ways come first. */
type FoodDetailsFormProps = {
  date: string
  onAdd: (food: NewFood) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}

function FoodDetailsForm({ date, onAdd, open, onOpenChange }: FoodDetailsFormProps) {
  // Changing the key empties the form after each food is added.
  const [added, setAdded] = useState(0)
  return (
    <details
      className="how-calculated food-details"
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
    >
      <summary>Know the numbers? Enter them</summary>
      <FoodNumbersForm
        key={added}
        initial={EMPTY_FOOD_FORM}
        date={date}
        submitLabel="Add food"
        onSubmit={(food) => {
          onAdd(food)
          setAdded((count) => count + 1)
        }}
      />
    </details>
  )
}
