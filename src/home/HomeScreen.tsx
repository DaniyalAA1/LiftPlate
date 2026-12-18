import { useState, type FormEvent } from 'react'
import { restaurantMenu } from '../foods/foodDatabase.ts'
import { foundFoodEntry } from '../foods/foundFood.ts'
import { useFoodDatabase } from '../foods/useFoodDatabase.ts'
import { useLikes } from '../likes/likesContext.ts'
import { redMeatMealsInWeek } from '../likes/likesStorage.ts'
import { treatCalories } from '../plan/treats.ts'
import { weekStart, weeklyRedMeatMeals } from '../plan/redMeat.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { dayPlan } from '../tracker/dayPlan.ts'
import type { FoodEntry, NewFood } from '../tracker/foodLog.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { addMore } from '../tracker/moreNutrients.ts'
import { SaveToMySnacks } from '../tracker/MySnacks.tsx'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { targetsForDay } from '../tracker/workouts.ts'
import { useCampusDate } from '../useCampusDate.ts'
import { homeTips, restaurantPicks } from './eatingOut.ts'
import {
  budgetLessTreat,
  dayMeals,
  homeBudget,
  mealsAhead,
  sugarLeftForTreat,
  homeChoices,
  homeMealFood,
  homeMeals,
  homeTreat,
  portionText,
  treatAmounts,
  type HomeBudget,
  type HomeMeal,
  type HomeMealName,
} from './homePlanner.ts'

type MealsPerDay = 2 | 3
const MEALS_PER_DAY_KEY = 'home-meals-per-day-v1'

/** How many meals a day at home has, as the student last chose it on this phone. */
function loadMealsPerDay(): MealsPerDay {
  try {
    return localStorage.getItem(MEALS_PER_DAY_KEY) === '2' ? 2 : 3
  } catch {
    return 3
  }
}

function saveMealsPerDay(mealsPerDay: MealsPerDay) {
  try {
    localStorage.setItem(MEALS_PER_DAY_KEY, String(mealsPerDay))
  } catch {
    // Storage refused (private browsing): the choice lasts until the page closes.
  }
}

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/** The meal it is about time for, by this phone's clock: home may not be in campus time. */
function mealByClock(now: Date, mealsPerDay: MealsPerDay): HomeMealName {
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (minutes < 10 * 60 + 30) return mealsPerDay === 2 ? 'Lunch' : 'Breakfast'
  if (minutes < 15 * 60) return 'Lunch'
  if (minutes < 21 * 60) return 'Dinner'
  return 'Snack'
}

/**
 * Days away from the dining halls: meals to make at home sized to what is left of the day,
 * the best orders at a chain restaurant, and tips. Whatever is logged here counts on Today.
 */
export function HomeScreen({
  profile,
  onOpenProfile,
}: {
  profile: Profile | null
  onOpenProfile: () => void
}) {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  const today = useCampusDate()
  const [mealsPerDay, setMealsPerDay] = useState<MealsPerDay>(loadMealsPerDay)
  const [meal, setMeal] = useState<HomeMealName>(() => mealByClock(new Date(), mealsPerDay))
  const [withTreat, setWithTreat] = useState(false)
  const [justLogged, setJustLogged] = useState<FoodEntry | null>(null)

  if (profile === null) {
    return (
      <section className="today-card" aria-labelledby="home-heading">
        <h2 id="home-heading">Eating at home</h2>
        <p className="hint">
          Set up your profile first, and meals at home are sized to your targets.
        </p>
        <button type="button" className="primary-button" onClick={onOpenProfile}>
          Set up my profile
        </button>
      </section>
    )
  }

  const plan = dayPlan(profile, {
    date: today,
    loggedMeals: likes.data.meals,
    foods: foodLog.entries,
    workouts: workoutLog.entries,
  })
  const targets = targetsForDay(profile, workoutLog.entries, today)
  const eatenMore = addMore([
    ...likes.data.meals.filter((each) => each.date === today),
    ...plan.foods,
  ])
  const eaten = {
    ...plan.eatenNutrients,
    calories: plan.eaten,
    omega3Grams: eatenMore.more?.omega3Grams ?? 0,
  }
  const meals = dayMeals(mealsPerDay)
  const mealsLeft = mealsAhead(meal, meals)
  const fullBudget = homeBudget(targets, eaten, meal, meals)
  // Each meal ahead takes its share in turn, so each gets the same as this one.
  const dayAhead = meals.slice(meals.indexOf(meal))
  const treatsOn = profile.sweetTreats.mode !== 'off'
  const treat =
    treatsOn && withTreat
      ? homeTreat(
          treatCalories(profile.sweetTreats.size),
          profile.restrictions,
          sugarLeftForTreat(targets, eaten.sugarGrams, mealsLeft),
        )
      : null
  const budget = treat ? budgetLessTreat(fullBudget, treatAmounts(treat)) : fullBudget
  const redMeatSoFar = redMeatMealsInWeek(
    likes.data,
    weekStart(today),
    weekStart,
    { date: today, mealName: meal },
    foodLog.entries,
  )
  const ideas = homeMeals(
    meal,
    budget,
    homeChoices(profile, weeklyRedMeatMeals(profile.redMeatLimit) - redMeatSoFar),
    3,
    // What was logged today, so a dish already eaten moves down and the day has some variety.
    foodLog.entries.filter((entry) => entry.date === today).map((entry) => entry.name),
  )
  const dayFull = fullBudget.calories < 100

  function log(food: NewFood) {
    setJustLogged(foodLog.add({ ...food, date: today }))
  }

  return (
    <>
      <section className="today-card" aria-labelledby="home-heading">
        <h2 id="home-heading">Eating at home</h2>
        <p className="hint">
          For break, or any day away from the dining halls. Meals are sized to what is left of your
          day, and anything you log here counts on Today.
        </p>
        <p className="home-left">
          <strong>{formatNumber(Math.max(0, targets.calories - eaten.calories))}</strong> calories
          and{' '}
          <strong>{formatNumber(Math.max(0, targets.proteinGrams - eaten.proteinGrams))} g</strong>{' '}
          protein left today
        </p>
        <div className="segmented" role="group" aria-label="Meals today">
          {([2, 3] as const).map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={mealsPerDay === count}
              onClick={() => {
                setMealsPerDay(count)
                saveMealsPerDay(count)
                if (!dayMeals(count).includes(meal) && meal !== 'Snack') setMeal('Lunch')
                setJustLogged(null)
              }}
            >
              {count} meals today
            </button>
          ))}
        </div>
        <div className="segmented home-meals" role="group" aria-label="Which meal">
          {[...meals, 'Snack' as const].map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={meal === each}
              onClick={() => {
                setMeal(each)
                setJustLogged(null)
              }}
            >
              {each}
            </button>
          ))}
        </div>
        {treatsOn && meal !== 'Snack' && (
          <button
            type="button"
            className="small-button treat-switch"
            aria-pressed={withTreat}
            onClick={() => setWithTreat((current) => !current)}
          >
            {withTreat ? 'Take the treat off' : '🍦 Add a sweet treat to this meal'}
          </button>
        )}
        {treat && (
          <p className="hint">
            Treat: {portionText(treat)} (about {formatNumber(treatAmounts(treat).calories)} cal),
            set aside first; the meal is sized around it.
          </p>
        )}
        {mealsLeft > 1 && (
          <p className="hint">
            The rest of your day:{' '}
            {dayAhead
              .map((each) => `${each.toLowerCase()} about ${formatNumber(fullBudget.calories)} cal`)
              .join(', ')}
            . Each meal is its share, so the ideas add up to your day.
          </p>
        )}
        {justLogged && (
          <div className="logged-note" role="status">
            <p>
              Logged {justLogged.name} ({formatNumber(justLogged.calories)} cal,{' '}
              {formatNumber(justLogged.proteinGrams ?? 0)} g protein). It counts on Today, and the
              next meal here adjusts.
            </p>
            <div className="logged-actions">
              <button
                type="button"
                className="small-button"
                onClick={() => {
                  foodLog.remove(justLogged.id)
                  setJustLogged(null)
                }}
              >
                Undo
              </button>
              <SaveToMySnacks food={justLogged} />
            </div>
          </div>
        )}
        {dayFull ? (
          <p className="hint">
            Your day’s calories are used up, so there is nothing to size a {meal.toLowerCase()} to.
            If you are hungry, vegetables and a lean protein are the lightest choice.
          </p>
        ) : ideas.length === 0 ? (
          <p className="hint">
            No home meal fits your restrictions for {meal.toLowerCase()}. Search any food on the
            Today tab instead.
          </p>
        ) : (
          <ol className="home-ideas" aria-label={`Ideas for ${meal.toLowerCase()}`}>
            {ideas.map((idea) => (
              <HomeIdea
                key={idea.recipe.id}
                idea={idea}
                onEat={() => log(homeMealFood(idea, today, treat ? treatAmounts(treat) : null))}
              />
            ))}
          </ol>
        )}
        <p className="field-hint">
          Numbers come from the USDA food database, for food cooked without salt. Salt you add
          counts on top: ¼ teaspoon is about 575 mg of sodium.
        </p>
      </section>

      <EatingOut budget={fullBudget} snack={meal === 'Snack'} onLog={log} />

      <section className="today-card" aria-labelledby="home-tips-heading">
        <h2 id="home-tips-heading">Tips for today</h2>
        <ul className="home-tips">
          {homeTips(profile, targets, eaten, mealsLeft).map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>
    </>
  )
}

function HomeIdea({ idea, onEat }: { idea: HomeMeal; onEat: () => void }) {
  const { amounts } = idea
  const numbers = [
    `${formatNumber(amounts.calories)} cal`,
    `${formatNumber(amounts.proteinGrams ?? 0)} g protein`,
    `${formatNumber(amounts.carbGrams ?? 0)} g carbs`,
    `${formatNumber(amounts.fatGrams ?? 0)} g fat`,
    `${formatNumber(amounts.fiberGrams ?? 0)} g fiber`,
    `${formatNumber(amounts.sodiumMilligrams ?? 0)} mg sodium`,
  ]
  return (
    <li>
      <article className="home-idea" aria-label={idea.recipe.name}>
        <h3>{idea.recipe.name}</h3>
        <ul className="home-parts">
          {idea.parts.map((part) => (
            <li key={part.key}>{portionText(part)}</li>
          ))}
        </ul>
        <p className="hint">{idea.recipe.how}</p>
        <p className="home-numbers">{numbers.join(' · ')}</p>
        <button type="button" className="primary-button" onClick={onEat}>
          I ate this
        </button>
      </article>
    </li>
  )
}

/** The best orders at a chain restaurant for this meal, from its published numbers. */
function EatingOut({
  budget,
  snack,
  onLog,
}: {
  budget: HomeBudget
  snack: boolean
  onLog: (food: NewFood) => void
}) {
  const { database, status, load } = useFoodDatabase()
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState('')

  async function search(event: FormEvent) {
    event.preventDefault()
    setAsked(typed.trim())
    await load()
  }

  const menus = database && asked !== '' ? restaurantMenu(database, asked) : []
  const [first] = menus
  const picks = first ? restaurantPicks(first.foods, budget, snack) : []

  return (
    <section className="today-card" aria-labelledby="eating-out-heading">
      <h2 id="eating-out-heading">Eating out</h2>
      <form className="home-restaurant" onSubmit={(event) => void search(event)} noValidate>
        <label className="field">
          <span className="field-label">Which restaurant?</span>
          <input
            type="search"
            placeholder="Panera, Subway, Starbucks…"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <button type="submit" className="small-button" disabled={typed.trim().length < 2}>
          Best picks
        </button>
      </form>
      {status === 'loading' && (
        <p className="hint" role="status">
          Getting the restaurant list (only the first time)…
        </p>
      )}
      {status === 'failed' && (
        <p className="hint">The restaurant list couldn’t load. Check your signal and try again.</p>
      )}
      {database && asked !== '' && menus.length === 0 && (
        <p className="hint">
          No chain called “{asked}” in the list. Search the dish itself on the Today tab, or use the
          tips below.
        </p>
      )}
      {first && (
        <>
          <p className="hint">
            Best fits at {first.restaurant} for what is left of your day
            {menus.length > 1
              ? ` (also matched: ${menus
                  .slice(1, 3)
                  .map((menu) => menu.restaurant)
                  .join(', ')})`
              : ''}
            . Numbers are the chain’s own, from 2018, so check the current menu.
          </p>
          <ol className="own-plate-results" aria-label={`Best picks at ${first.restaurant}`}>
            {picks.map(({ food }) => (
              <li key={food.id}>
                <button
                  type="button"
                  className="own-plate-add"
                  onClick={() => onLog(foundFoodEntry(food, food.portions[0], 1, ''))}
                >
                  <span className="own-plate-name">
                    {food.name.replace(`${first.restaurant} `, '')}
                  </span>
                  <span className="own-plate-detail">
                    {formatNumber(food.amounts.calories)} cal ·{' '}
                    {formatNumber(food.amounts.proteinGrams ?? 0)} g protein ·{' '}
                    {formatNumber(food.amounts.sodiumMilligrams ?? 0)} mg sodium · tap to log
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}
