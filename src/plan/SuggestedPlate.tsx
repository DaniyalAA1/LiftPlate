import { Buddy } from '../fun/Buddy.tsx'
import { useLikes } from '../likes/likesContext.ts'
import { MINUTES_TO_EAT, type LoggedMeal, waitingMealFor } from '../likes/likesStorage.ts'
import type { Meal, MealHours, Station } from '../menuTypes.ts'
import { MEAL_NAMES, type Profile } from '../profile/profileTypes.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import {
  addNutrients,
  eatenWithoutMeal,
  formatAmount,
  leftText,
  nutrientRows,
  mealNutrition,
  nutrientsOfTotals,
  type Nutrients,
} from '../tracker/nutrients.ts'
import { dayPlan } from '../tracker/dayPlan.ts'
import { targetsForDay } from '../tracker/workouts.ts'
import type { Targets } from '../profile/targets.ts'
import { snackNote } from '../tracker/snacks.ts'
import type { LineEstimate } from './lineTimes.ts'
import { platesNow } from './platesNow.ts'
import { LongLineButtons, MealTimingNote, PlateLines } from './MealTiming.tsx'
import { totalsOf, type MealBudget, type Plate, type PlateRole } from './plateBuilder.ts'
import { useState } from 'react'
import { OwnPlate } from './OwnPlate.tsx'
import { partCalories, whereAndHowMuch } from './plateDisplay.ts'
import {
  BOX_SECTION,
  BOX_SECTION_LABELS,
  FRIDGE_NOTE,
  STAFF_SERVED_NOTE,
  staffServedOnly,
} from './toGo.ts'
import { nextTreatNote, treatCalories, type TreatSettings } from './treats.ts'
import { RED_MEAT_GRAMS_PER_MEAL, weeklyRedMeatMeals, type RedMeatLimit } from './redMeat.ts'

const ROLE_LABELS: Record<PlateRole, string> = {
  main: 'Main',
  extraProtein: 'Protein',
  side: 'Side',
  vegetable: 'Veggie',
  starch: 'Starch',
  treat: 'Treat',
}

export function Total({
  label,
  amount,
  goal,
  unit,
}: {
  label: string
  amount: number
  goal: string
  unit: string
}) {
  return (
    <div className="target">
      <dt>{label}</dt>
      <dd>
        {Math.round(amount).toLocaleString('en-US')}
        {unit}
      </dd>
      <dd className="target-detail">{goal}</dd>
    </div>
  )
}

/** A plate's dishes: what each is, how much, where to get it, and its calories. */
export function PlateParts({ plate, toGo }: { plate: Plate; toGo: boolean }) {
  return (
    <ul className="plate-parts">
      {plate.parts.map((part) => (
        <li key={part.role}>
          <span className="plate-role">{ROLE_LABELS[part.role]}</span>
          <span className="plate-dish">
            {part.servings} × {part.item.name}
          </span>
          <span className="plate-where">
            {whereAndHowMuch(part)}
            {toGo && (
              <span className="box-section"> · {BOX_SECTION_LABELS[BOX_SECTION[part.role]]}</span>
            )}
          </span>
          <span className="plate-calories">{partCalories(part)}</span>
        </li>
      ))}
    </ul>
  )
}

/** One line on how this plate fits the student's weekly red meat limit. */
function RedMeatNote({
  limit,
  mealsSoFar,
  plateHasRedMeat,
}: {
  limit: RedMeatLimit
  mealsSoFar: number
  plateHasRedMeat: boolean
}) {
  if (limit === 'noLimit') return null
  if (limit === 'none') return <p className="hint">No red meat, as set in your profile.</p>
  const allowed = weeklyRedMeatMeals(limit)
  const ounces = Math.round(RED_MEAT_GRAMS_PER_MEAL / 28.35)
  let note: string
  if (mealsSoFar >= allowed) note = 'This week’s are used up, so this plate has none.'
  else if (plateHasRedMeat) note = `This plate keeps it to about ${ounces} oz.`
  else note = 'This plate has none.'
  return (
    <p className="hint red-meat-note">
      Red meat this week: {mealsSoFar} of {allowed} meals. {note}
    </p>
  )
}

/** One line saying this is a treat meal, and how the week's treats stand. */
function TreatNote({
  settings,
  treatsSoFar,
  found,
}: {
  settings: TreatSettings
  treatsSoFar: number
  found: boolean
}) {
  const calories = treatCalories(settings.size)
  const week =
    settings.mode === 'perWeek' ? ` Treats this week: ${treatsSoFar} of ${settings.perWeek}.` : ''
  const text = found
    ? `Treat meal: about ${calories} calories of this meal are set aside for dessert.`
    : `Treat meal, but no dessert near ${calories} calories fits this meal today.`
  return (
    <p className="hint">
      {text}
      {week}
    </p>
  )
}

/** Whether a logged meal is this plate: the same dishes, in any order. */
function isLoggedPlate(plate: Plate, logged: LoggedMeal): boolean {
  const names = (list: string[]) => [...list].sort().join('|')
  return (
    names(plate.parts.map((part) => part.item.name)) ===
    names(logged.dishes.map((loggedDish) => loggedDish.name))
  )
}

/** "Logged" with buttons to rate now or undo, shown under the plate the student chose. */
function LoggedNote({
  logged,
  mealName,
  showDishes = false,
  onEdit,
}: {
  logged: LoggedMeal
  mealName: string
  /** Opens the logged plate so the student can change what they ate. */
  onEdit: () => void
  /** Lists what was logged, for a plate that is not one of the options shown. */
  showDishes?: boolean
}) {
  const likes = useLikes()
  const calories =
    logged.calories === undefined ? '' : ` (${logged.calories.toLocaleString('en-US')} cal)`
  return (
    <div className="logged-note" role="status">
      {showDishes && (
        <p>
          Your {mealName.toLowerCase()}: {logged.dishes.map((dish) => dish.name).join(', ')}
          {calories}.
        </p>
      )}
      <p>
        Logged. The app will ask how your {mealName.toLowerCase()} was in about {MINUTES_TO_EAT}{' '}
        minutes.
      </p>
      <LongLineButtons logged={logged} />
      <div className="button-row">
        <button
          type="button"
          className="primary-button"
          onClick={() => likes.actions.rateNow(logged.id)}
        >
          Done eating? Rate it now
        </button>
        <button type="button" onClick={onEdit}>
          Edit what I ate
        </button>
        <button type="button" onClick={() => likes.actions.unlogMeal(logged.id)}>
          Undo
        </button>
      </div>
    </div>
  )
}

type PlateOptionProps = {
  plate: Plate
  number: number
  budget: MealBudget
  profile: Profile
  redMeatMealsSoFar: number
  /** True when this is the plate the student logged for this meal. */
  chosen: boolean
  /** True when another plate was logged, so this one is not offered. */
  otherChosen: boolean
  onEat: (plate: Plate) => void
  onEdit: () => void
  logged: LoggedMeal | null
  mealName: string
  /** Shows which section of the to-go box each dish goes in. */
  toGo: boolean
  /** The expected line at a station. */
  estimateFor: (station: string) => LineEstimate
  /** Eaten today at other meals and snacks, and the day's targets, for "Your day after". */
  dayBefore: { eaten: Nutrients; targets: Targets }
}

/** One of the suggested plates: its dishes, totals, and a button to eat it. */
function PlateOption({
  plate,
  number,
  budget,
  profile,
  redMeatMealsSoFar,
  chosen,
  otherChosen,
  onEat,
  onEdit,
  logged,
  mealName,
  toGo,
  estimateFor,
  dayBefore,
}: PlateOptionProps) {
  const headingId = `plate-option-${number}`
  const formatGoal = (amount: number, unit: string, word: string) =>
    `${word} ${Math.round(amount).toLocaleString('en-US')}${unit}`
  const mainDish = plate.parts.find((part) => part.role === 'main')
  return (
    <article
      className={`plate-option${chosen ? ' plate-option-chosen' : ''}`}
      aria-labelledby={headingId}
    >
      <h3 id={headingId}>
        Option {number}
        {number === 1 && <span className="plate-option-tag">Best fit</span>}
        {chosen && <span className="plate-option-tag">Your choice</span>}
      </h3>
      {mainDish && <p className="plate-option-main">Built around {mainDish.item.name}</p>}
      <PlateParts plate={plate} toGo={toGo} />
      <PlateLines
        stations={[
          ...new Set(
            plate.parts.filter((part) => part.role !== 'treat').map((part) => part.stationName),
          ),
        ]}
        estimateFor={estimateFor}
      />
      <dl className="target-grid">
        <Total
          label="Calories"
          amount={plate.totals.calories}
          goal={formatGoal(budget.calories, '', 'of')}
          unit=""
        />
        <Total
          label="Protein"
          amount={plate.totals.proteinGrams}
          goal={formatGoal(budget.proteinGrams, ' g', 'goal')}
          unit=" g"
        />
        <Total
          label="Carbs"
          amount={plate.totals.carbGrams}
          goal={formatGoal(budget.carbGrams, ' g', 'goal')}
          unit=" g"
        />
        <Total
          label="Fat"
          amount={plate.totals.fatGrams}
          goal={formatGoal(budget.fatGrams, ' g', 'goal')}
          unit=" g"
        />
        <Total
          label="Fiber"
          amount={plate.totals.fiberGrams}
          goal={formatGoal(budget.fiberGrams, ' g', 'goal')}
          unit=" g"
        />
      </dl>
      <p className="hint plate-sodium">
        Sodium: {Math.round(plate.totals.sodiumMilligrams).toLocaleString('en-US')} mg, aim for this
        meal under {Math.round(budget.sodiumGoalMilligrams).toLocaleString('en-US')} mg. Sugar{' '}
        {Math.round(plate.totals.sugarGrams)} g (under {Math.round(budget.sugarLimitGrams)} g),
        saturated fat {Math.round(totalsOf(plate.parts).saturatedFatGrams)} g (under{' '}
        {Math.round(budget.saturatedFatLimitGrams)} g).
      </p>
      <DayAfterPlate
        dayBefore={dayBefore}
        plate={nutrientsOfTotals(totalsOf(plate.parts))}
        mealWord={mealName.toLowerCase()}
      />
      <RedMeatNote
        limit={profile.redMeatLimit}
        mealsSoFar={redMeatMealsSoFar}
        plateHasRedMeat={plate.parts.some((part) => part.meat === 'red')}
      />
      {chosen && logged && <LoggedNote logged={logged} mealName={mealName} onEdit={onEdit} />}
      {!chosen && !otherChosen && (
        <button type="button" className="primary-button eat-button" onClick={() => onEat(plate)}>
          I'm eating this
        </button>
      )}
    </article>
  )
}

type ToGoSwitchProps = {
  mealName: string
  toGo: boolean
  /** True when the profile starts this meal on "To go". */
  usuallyToGo: boolean
  onChange: (toGo: boolean) => void
  /** Makes this meal start on "To go" every time, or stops it. */
  onChangeUsual: (usuallyToGo: boolean) => void
}

/** "Eat here" or "To go" for this meal, and a way to make "To go" this meal's default. */
function ToGoSwitch({ mealName, toGo, usuallyToGo, onChange, onChangeUsual }: ToGoSwitchProps) {
  const meal = mealName.toLowerCase()
  // Only the three main meals can be a profile default.
  const canBeUsual = MEAL_NAMES.some((name) => name === mealName)
  return (
    <div className="to-go-switch">
      <div className="segmented" role="group" aria-label="Where you will eat">
        <button type="button" aria-pressed={!toGo} onClick={() => onChange(false)}>
          Eat here
        </button>
        <button type="button" aria-pressed={toGo} onClick={() => onChange(true)}>
          To go
        </button>
      </div>
      {canBeUsual && usuallyToGo && (
        <p className="hint">
          Your {meal} always starts on To go.{' '}
          <button type="button" className="link-button" onClick={() => onChangeUsual(false)}>
            Stop
          </button>
        </p>
      )}
      {canBeUsual && !usuallyToGo && toGo && (
        <button type="button" className="link-button" onClick={() => onChangeUsual(true)}>
          Always start {meal} on To go
        </button>
      )}
    </div>
  )
}

type SuggestedPlateProps = {
  meal: Meal
  /** The ice cream bar's soft serve can be a treat. */
  selfServeBars: Station[]
  menuDate: string
  profile: Profile | null
  onOpenProfile: () => void
  onSaveProfile: (profile: Profile) => boolean
  /** The hall's short name, for "Find a dish at ISR". */
  hallName: string
  /** How many snacks today's plan leaves room for; the profile's routine when left out. */
  snacksPerDay?: number
  /** When each meal is served today, from the university's hours page. */
  hours?: MealHours[]
  /** The time now on campus, as minutes after midnight; left out when not today's menu. */
  nowMinutes?: number
}

/** The best plates for this meal, built from dishes that fit the student's profile. */
export function SuggestedPlate({
  meal,
  selfServeBars,
  menuDate,
  profile,
  onOpenProfile,
  onSaveProfile,
  hallName,
  snacksPerDay,
  hours,
  nowMinutes,
}: SuggestedPlateProps) {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  // "Eat here" or "To go" chosen on this visit, by meal; meals not switched use the profile.
  const [toGoByMeal, setToGoByMeal] = useState<Record<string, boolean>>({})
  // The id of the logged meal being edited, if any.
  const [editingId, setEditingId] = useState<string | null>(null)
  if (profile === null) {
    return (
      <section className="plate-card" aria-labelledby="plate-heading">
        <Buddy kind="burger" />
        <h2 id="plate-heading">Suggested plates</h2>
        <p className="hint">
          Set up your profile in the Profile tab to get a plate picked for your targets and
          restrictions.
        </p>
        <button type="button" className="primary-button" onClick={onOpenProfile}>
          Set up my profile
        </button>
      </section>
    )
  }

  const mealName = MEAL_NAMES.find((name) => name === meal.name)
  const usuallyToGo = mealName !== undefined && profile.toGoMeals.includes(mealName)
  const toGo = toGoByMeal[meal.name] ?? usuallyToGo
  // What was eaten earlier today, on other plates and in the food log, moves this share.
  // The usual snacks are set aside first; the meals share what is left of the day.
  const {
    regular,
    snacks,
    adjusted,
    timing,
    estimateFor,
    plates,
    redMeatMealsSoFar,
    treatsSoFar,
    treatDue,
    treatOnPlate,
  } = platesNow({
    meal,
    selfServeBars,
    menuDate,
    hallName,
    profile,
    likesData: likes.data,
    likesModel: likes.model,
    foods: foodLog.entries,
    workouts: workoutLog.entries,
    toGo,
    snacksPerDay,
    hours,
    nowMinutes,
  })
  const snackLine = snackNote(profile, snacks, regular.calories)
  const budget = adjusted.budget
  const loggedHere = waitingMealFor(likes.data, menuDate, meal.name)
  const today = dayPlan(profile, {
    date: menuDate,
    loggedMeals: likes.data.meals,
    foods: foodLog.entries,
    workouts: workoutLog.entries,
  })
  const dayBefore = {
    eaten: eatenWithoutMeal(today.eatenNutrients, loggedHere),
    targets: targetsForDay(profile, workoutLog.entries, menuDate),
  }
  const workoutShare = adjusted.workoutCalories
  const upcomingTreat = nextTreatNote(
    profile.sweetTreats,
    meal.name,
    profile.mealsEaten,
    menuDate,
    treatsSoFar,
  )
  const logged = waitingMealFor(likes.data, menuDate, meal.name)
  const chosenIndex = logged ? plates.findIndex((plate) => isLoggedPlate(plate, logged)) : -1
  const editingMeal = logged !== null && editingId === logged.id ? logged : null
  const startEditing = () => setEditingId(logged?.id ?? null)
  const usuallyEaten = profile.mealsEaten.some((name) => name === meal.name)
  const eat = (plate: Plate) =>
    likes.actions.logMeal({
      date: menuDate,
      mealName: meal.name,
      calories: plate.totals.calories,
      ...mealNutrition(
        plate.parts.map((part) => ({
          nutrition: part.item.nutrition!,
          servings: part.servings,
        })),
      ),
      dishes: plate.parts.map((part) => ({
        name: part.item.name,
        stationName: part.stationName,
        meat: part.meat ?? null,
        treat: part.role === 'treat',
        servings: part.servings,
      })),
    })

  return (
    <section className="plate-card" aria-labelledby="plate-heading">
      <Buddy kind="burger" />
      <h2 id="plate-heading">Suggested plates</h2>
      <ToGoSwitch
        mealName={meal.name}
        toGo={toGo}
        usuallyToGo={usuallyToGo}
        onChange={(value) => setToGoByMeal({ ...toGoByMeal, [meal.name]: value })}
        onChangeUsual={(value) => {
          if (mealName === undefined) return
          onSaveProfile({
            ...profile,
            toGoMeals: value
              ? [...profile.toGoMeals, mealName]
              : profile.toGoMeals.filter((name) => name !== mealName),
          })
        }}
      />
      <MealTimingNote mealName={meal.name} timing={timing} />
      {!usuallyEaten && (
        <p className="hint">
          You don't usually eat {meal.name.toLowerCase()}, so this plate uses one meal's share of
          your targets.
        </p>
      )}
      {treatDue && (
        <TreatNote settings={profile.sweetTreats} treatsSoFar={treatsSoFar} found={treatOnPlate} />
      )}
      {upcomingTreat && <p className="hint">{upcomingTreat}</p>}
      {snackLine && <p className="hint">{snackLine}</p>}
      {workoutShare > 0 && (
        <p className="hint workout-note">
          Today's workouts add {Math.round(workoutShare).toLocaleString('en-US')} calories to this
          plate, mostly as carbs to refuel.
        </p>
      )}
      {adjusted.note && <p className="hint adjustment-note">{adjusted.note}</p>}
      {/* The student's own plate, or one logged before the menu changed, matches no option. */}
      {logged && chosenIndex === -1 && (
        <LoggedNote logged={logged} mealName={meal.name} showDishes onEdit={startEditing} />
      )}
      {plates.length === 0 ? (
        <p className="hint">
          {timing.status === 'open'
            ? `No plate fits your calories, your restrictions, and the lines in the ${timing.minutesLeft} minutes left.`
            : 'No plate from this meal fits both your calories and your restrictions.'}{' '}
          You can still choose from the dishes below.
        </p>
      ) : (
        <>
          {plates.length > 1 && (
            <p className="hint">
              {plates.length} plates, each built around a different main. Pick the one you want.
            </p>
          )}
          {toGo && (
            <p className="hint">
              Each plate fits one to-go box: the main in the big half, the side and starch in the
              quarters, and no soups.{' '}
              {meal.stations.some((station) => staffServedOnly(station.name)) &&
                `${STAFF_SERVED_NOTE} `}
              {FRIDGE_NOTE}
            </p>
          )}
          {plates.map((plate, index) => (
            <PlateOption
              key={plate.parts.map((part) => part.item.id).join('-')}
              plate={plate}
              number={index + 1}
              budget={budget}
              profile={profile}
              redMeatMealsSoFar={redMeatMealsSoFar}
              chosen={index === chosenIndex}
              otherChosen={logged !== null && index !== chosenIndex}
              onEat={eat}
              onEdit={startEditing}
              logged={logged}
              mealName={meal.name}
              toGo={toGo}
              estimateFor={estimateFor}
              dayBefore={dayBefore}
            />
          ))}
        </>
      )}
      <OwnPlate
        // A new key starts the panel fresh from the logged plate each time editing opens.
        key={editingMeal ? 'edit' : 'own'}
        editing={editingMeal}
        onFinishEditing={() => setEditingId(null)}
        meal={meal}
        selfServeBars={selfServeBars}
        menuDate={menuDate}
        hallName={hallName}
        restrictions={profile.restrictions}
      />
    </section>
  )
}

/** Every nutrient for the day if the student eats this plate, against the day's targets. */
function DayAfterPlate({
  dayBefore,
  plate,
  mealWord,
}: {
  dayBefore: { eaten: Nutrients; targets: Targets }
  plate: Nutrients
  mealWord: string
}) {
  const after = addNutrients(dayBefore.eaten, plate)
  return (
    <details className="how-calculated day-after">
      <summary>Your day after this {mealWord}</summary>
      <ul className="day-after-list">
        {nutrientRows(dayBefore.targets).map((row) => (
          <li
            key={row.key}
            className={
              row.kind !== 'goal' && after[row.key] > row.target ? 'nutrient-over' : undefined
            }
          >
            <span>
              <strong>{row.label}</strong> {formatAmount(row.key, after[row.key])} of{' '}
              {formatAmount(row.key, row.target)}
            </span>
            <span className="nutrient-left">{leftText(row, after[row.key])}</span>
          </li>
        ))}
      </ul>
      <p className="hint">
        Counts everything logged today at other meals and snacks, plus this plate.
      </p>
    </details>
  )
}
