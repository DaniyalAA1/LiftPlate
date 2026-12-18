import { Buddy } from '../fun/Buddy.tsx'
import { useLikes } from '../likes/likesContext.ts'
import { MINUTES_TO_EAT, type LoggedMeal, waitingMealFor } from '../likes/likesStorage.ts'
import type { Meal, MealHours, Station } from '../menuTypes.ts'
import { MEAL_NAMES, type Profile } from '../profile/profileTypes.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { eatenWithoutMeal, mealNutrition, nutrientsOfTotals } from '../tracker/nutrients.ts'
import { dayPlan } from '../tracker/dayPlan.ts'
import { targetsForDay } from '../tracker/workouts.ts'
import { snackNote } from '../tracker/snacks.ts'
import type { LineEstimate } from './lineTimes.ts'
import { platesNow } from './platesNow.ts'
import { LongLineButtons, MealTimingNote, PlateLines } from './MealTiming.tsx'
import { totalsOf, type MealBudget, type Plate, type PlateRole } from './plateBuilder.ts'
import { findHall } from '../diningHalls.ts'
import { useState } from 'react'
import { OwnPlate } from './OwnPlate.tsx'
import { PlateGoalBars } from './PlateGoalBars.tsx'
import { budgetBeside, type DayPartner } from './dayPairing.ts'
import { DayTogether } from './DayTogether.tsx'
import { PlateNutrients, type DayBefore } from './PlateNutrients.tsx'
import { partCalories, plateMoreInfo, whereAndHowMuch } from './plateDisplay.ts'
import {
  BOX_SECTION,
  BOX_SECTION_LABELS,
  FRIDGE_NOTE,
  STAFF_SERVED_NOTE,
  staffServedOnly,
} from './toGo.ts'
import { mainOf, mealKey } from './weekPlan.ts'
import { loadWeekPlan } from './weekPlanStorage.ts'
import { nextTreatNote, treatCalories, type TreatSettings } from './treats.ts'
import { addMore } from '../tracker/moreNutrients.ts'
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

/** Says a dish left the suggestions, with Undo, after "Not for me". */
function BlockedNote({ dishName, onUndo }: { dishName: string; onUndo: () => void }) {
  const likes = useLikes()
  return (
    <p className="blocked-note" role="status">
      <span className="save-confirmation">{dishName} won't be suggested again.</span>{' '}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          likes.actions.unblockDish(dishName)
          onUndo()
        }}
      >
        Undo
      </button>
    </p>
  )
}

type PlatePartsProps = {
  plate: Plate
  toGo: boolean
  /**
   * Called after "Not for me", for a screen whose plate is replaced when a dish leaves it,
   * so the screen shows the confirmation. Without it, the confirmation shows here.
   */
  onBlock?: (dishName: string) => void
}

/**
 * A plate's dishes: what each is, how much, where to get it, and its calories, each with a
 * "Not for me" button that keeps the dish out of suggestions from then on.
 */
export function PlateParts({ plate, toGo, onBlock }: PlatePartsProps) {
  const likes = useLikes()
  const [justBlocked, setJustBlocked] = useState<string | null>(null)
  return (
    <>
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
            <button
              type="button"
              className="link-button not-for-me"
              aria-label={`Not for me: never suggest ${part.item.name}`}
              onClick={() => {
                likes.actions.blockDish(part.item.name)
                if (onBlock) onBlock(part.item.name)
                else setJustBlocked(part.item.name)
              }}
            >
              Not for me
            </button>
          </li>
        ))}
      </ul>
      {justBlocked && <BlockedNote dishName={justBlocked} onUndo={() => setJustBlocked(null)} />}
    </>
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
  chosen,
}: {
  settings: TreatSettings
  treatsSoFar: number
  found: boolean
  chosen: boolean
}) {
  const calories = treatCalories(settings.size)
  const week =
    settings.mode === 'perWeek' ? ` Treats this week: ${treatsSoFar} of ${settings.perWeek}.` : ''
  const what = chosen ? 'Treat added' : 'Treat meal'
  const text = found
    ? `${what}: about ${calories} calories of this meal are set aside for dessert, and the rest of the plate makes room.`
    : `${what}, but no dessert near ${calories} calories fits this meal today.`
  return (
    <p className="hint">
      {text}
      {week}
    </p>
  )
}

/**
 * Adds a treat to this meal, takes it off, or skips a planned one, so a treat can go with
 * any meal on any day (Daniyal, 2026-12-17). Hidden when treats are off in the profile.
 */
function TreatSwitch({
  settings,
  due,
  chosen,
  onChoose,
}: {
  settings: TreatSettings
  due: boolean
  chosen: boolean | null
  onChoose: (want: boolean | null) => void
}) {
  if (settings.mode === 'off') return null
  // Back to the profile's plan: in "anytime" that is no treat.
  const label = due
    ? chosen === true
      ? 'Take the treat off'
      : 'Skip the treat this time'
    : chosen === false
      ? 'Bring the treat back'
      : '🍦 Add a sweet treat to this meal'
  const next = due ? (chosen === true ? null : false) : chosen === false ? null : true
  return (
    <button
      type="button"
      className="small-button treat-switch"
      aria-pressed={due}
      onClick={() => onChoose(next)}
    >
      {label}
    </button>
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
  /** True when the week plan has this plate's main dish for this meal. */
  inWeekPlan: boolean
  onEat: (plate: Plate) => void
  onEdit: () => void
  logged: LoggedMeal | null
  mealName: string
  /** Shows which section of the to-go box each dish goes in. */
  toGo: boolean
  /** The expected line at a station. */
  estimateFor: (station: string) => LineEstimate
  /** Eaten today at other meals and snacks, and the day's targets, for "Your day after". */
  dayBefore: DayBefore
  /** After "Not for me": this option is replaced, so the plate card confirms it. */
  onBlock: (dishName: string) => void
  /** The other meals' plates this one was planned with today. */
  partners: DayPartner[]
  /** What is left of the day for this meal and its partners together. */
  dayBudget: MealBudget | null
  /** Calories eaten today so far, plus snacks still set aside. */
  caloriesBefore: number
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
  inWeekPlan,
  onEat,
  onEdit,
  logged,
  mealName,
  toGo,
  estimateFor,
  dayBefore,
  onBlock,
  partners,
  dayBudget,
  caloriesBefore,
}: PlateOptionProps) {
  const headingId = `plate-option-${number}`
  const mainDish = plate.parts.find((part) => part.role === 'main')
  return (
    <article
      className={`plate-option${chosen ? ' plate-option-chosen' : ''}`}
      aria-labelledby={headingId}
    >
      <h3 id={headingId}>
        Option {number}
        {number === 1 && <span className="plate-option-tag">Best fit</span>}
        {inWeekPlan && !chosen && <span className="plate-option-tag">In your week plan</span>}
        {chosen && <span className="plate-option-tag">Your choice</span>}
      </h3>
      {mainDish && <p className="plate-option-main">Built around {mainDish.item.name}</p>}
      <PlateParts plate={plate} toGo={toGo} onBlock={onBlock} />
      <PlateLines
        stations={[
          ...new Set(
            plate.parts.filter((part) => part.role !== 'treat').map((part) => part.stationName),
          ),
        ]}
        estimateFor={estimateFor}
      />
      <PlateGoalBars
        plate={plate}
        budget={
          dayBudget && partners.length > 0
            ? budgetBeside(
                dayBudget,
                partners.map((partner) => partner.plate),
              )
            : budget
        }
      />
      <DayTogether
        plate={plate}
        partners={partners}
        dayBefore={dayBefore}
        caloriesBefore={caloriesBefore}
        profile={profile}
      />
      <PlateNutrients
        dayBefore={dayBefore}
        plate={nutrientsOfTotals(totalsOf(plate.parts))}
        plateMore={plateMoreInfo(plate.parts)}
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
  /** Every meal served today, so this one is planned together with the others. */
  dayMeals?: Meal[]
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
  dayMeals,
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
  // The dish last taken out with "Not for me", for its confirmation and Undo.
  const [justBlocked, setJustBlocked] = useState<string | null>(null)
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
    treatChoice,
    treatOnPlate,
    partners,
    dayBudget,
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
    dayMeals,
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
  const dayBefore: DayBefore = {
    eaten: eatenWithoutMeal(today.eatenNutrients, loggedHere),
    eatenMore: addMore([
      ...today.meals.flatMap((planned) =>
        planned.status === 'eaten' && planned.mealName !== meal.name ? [planned.meal] : [],
      ),
      ...today.foods,
    ]),
    targets: targetsForDay(profile, workoutLog.entries, menuDate),
  }
  const workoutShare = adjusted.workoutCalories
  const upcomingTreat = nextTreatNote(
    profile.sweetTreats,
    meal.name,
    profile.mealsEaten,
    menuDate,
    treatsSoFar,
    treatChoice,
  )
  const logged = waitingMealFor(likes.data, menuDate, meal.name)
  const chosenIndex = logged ? plates.findIndex((plate) => isLoggedPlate(plate, logged)) : -1
  const editingMeal = logged !== null && editingId === logged.id ? logged : null
  const planned = loadWeekPlan(menuDate).planned[mealKey(menuDate, meal.name)]
  const plannedHall = findHall(planned?.hallId ?? null)?.shortName
  const plannedHere = plannedHall === hallName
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
        <TreatNote
          settings={profile.sweetTreats}
          treatsSoFar={treatsSoFar}
          found={treatOnPlate}
          chosen={treatChoice === true}
        />
      )}
      {upcomingTreat && <p className="hint">{upcomingTreat}</p>}
      {logged === null && (
        <TreatSwitch
          settings={profile.sweetTreats}
          due={treatDue}
          chosen={treatChoice}
          onChoose={(want) => likes.actions.chooseTreat(menuDate, meal.name, want)}
        />
      )}
      {snackLine && <p className="hint">{snackLine}</p>}
      {workoutShare > 0 && (
        <p className="hint workout-note">
          Today's workouts add {Math.round(workoutShare).toLocaleString('en-US')} calories to this
          plate, mostly as carbs to refuel.
        </p>
      )}
      {plannedHall && !plannedHere && logged === null && (
        <p className="hint">
          Your week plan has {meal.name.toLowerCase()} at {plannedHall} today.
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
          {justBlocked && (
            <BlockedNote dishName={justBlocked} onUndo={() => setJustBlocked(null)} />
          )}
          {plates.map((plate, index) => (
            <PlateOption
              // Servings too: two plates of the same dishes in different amounts must not
              // share a key, or a card from the last meal shown stays on screen.
              key={plate.parts.map((part) => `${part.item.id}x${part.servings}`).join('-')}
              plate={plate}
              number={index + 1}
              budget={budget}
              profile={profile}
              redMeatMealsSoFar={redMeatMealsSoFar}
              chosen={index === chosenIndex}
              otherChosen={logged !== null && index !== chosenIndex}
              inWeekPlan={plannedHere && mainOf(plate) === planned?.main}
              onEat={eat}
              onEdit={startEditing}
              logged={logged}
              mealName={meal.name}
              toGo={toGo}
              estimateFor={estimateFor}
              dayBefore={dayBefore}
              onBlock={setJustBlocked}
              partners={partners.get(plate) ?? []}
              dayBudget={dayBudget}
              caloriesBefore={today.eaten + today.snacksStillPlanned}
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
