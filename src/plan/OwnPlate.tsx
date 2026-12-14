import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { Meal, Station } from '../menuTypes.ts'
import type { Restrictions } from '../profile/restrictions.ts'
import { restrictionProblems } from '../profile/restrictions.ts'
import { DescribeFood } from '../tracker/DescribeFood.tsx'
import {
  EMPTY_FOOD_FORM,
  readFoodForm,
  type FoodFormValues,
  type NewFood,
} from '../tracker/foodLog.ts'
import { foodNutrients, nutrientsOfTotals, NUTRIENT_KEYS } from '../tracker/nutrients.ts'
import {
  addPick,
  changeServings,
  loggedDishes,
  menuDishes,
  NOT_FROM_MENU,
  ownPlateTotals,
  picksFromLogged,
  searchDishes,
  SERVING_STEP,
  type OwnPick,
} from './ownPlate.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

type OwnPlateProps = {
  meal: Meal
  selfServeBars: Station[]
  menuDate: string
  hallName: string
  restrictions: Restrictions | null
  /** A meal already logged, opened here so the student can change what they ate. */
  editing?: LoggedMeal | null
  /** Called when the student saves or cancels an edit. */
  onFinishEditing?: () => void
}

/**
 * "Ate something else?": the student builds the plate they really got from this meal's
 * dishes, or types in a meal from somewhere else, and logs it in place of a suggestion.
 */
export function OwnPlate({
  meal,
  selfServeBars,
  menuDate,
  hallName,
  restrictions,
  editing = null,
  onFinishEditing,
}: OwnPlateProps) {
  const likes = useLikes()
  const allDishes = menuDishes(meal, selfServeBars)
  // Editing starts from the logged plate; the parent remounts this with a new key per edit.
  const [{ picks: startingPicks, missing }] = useState(() =>
    editing ? picksFromLogged(allDishes, editing.dishes) : { picks: [], missing: [] },
  )
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState<OwnPick[]>(startingPicks)
  const [typed, setTyped] = useState<FoodFormValues>(EMPTY_FOOD_FORM)
  const [typedError, setTypedError] = useState<string | null>(null)
  const [justLogged, setJustLogged] = useState<string | null>(null)
  const mealWord = meal.name.toLowerCase()
  const results = searchDishes(allDishes, query)
  const totals = ownPlateTotals(picks)
  const panel = useRef<HTMLDetailsElement>(null)
  // On a phone the plate is far below the button, so bring it into view.
  useEffect(() => {
    if (editing) panel.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [editing])

  function logPicks() {
    likes.actions.logMeal({
      date: menuDate,
      mealName: meal.name,
      calories: Math.round(totals.calories),
      nutrients: nutrientsOfTotals(totals),
      dishes: loggedDishes(picks),
    })
    setPicks([])
    setQuery('')
    if (editing) {
      onFinishEditing?.()
      return
    }
    setJustLogged(`Logged your own ${mealWord}: ${formatNumber(totals.calories)} calories.`)
  }

  function logTyped(event: FormEvent) {
    event.preventDefault()
    const result = readFoodForm(typed, menuDate)
    if ('error' in result) {
      setTypedError(result.error)
      return
    }
    setTypedError(null)
    logOutsideMeal(result.food)
    setTyped(EMPTY_FOOD_FORM)
  }

  /** Logs a meal from somewhere else, with every nutrient that is known about it. */
  function logOutsideMeal(food: NewFood) {
    const { nutrients, complete } = foodNutrients(food)
    const anyKnown = NUTRIENT_KEYS.some((key) => food[key] !== null && food[key] !== undefined)
    likes.actions.logMeal({
      date: menuDate,
      mealName: meal.name,
      calories: food.calories,
      ...(anyKnown ? { nutrients } : {}),
      ...(anyKnown && !complete ? { nutrientsIncomplete: true } : {}),
      dishes: [{ name: food.name, stationName: NOT_FROM_MENU, meat: null }],
    })
    setJustLogged(
      `Logged ${food.name} as your ${mealWord}: ${formatNumber(food.calories)} calories.`,
    )
    if (editing) onFinishEditing?.()
  }

  return (
    <details className="how-calculated own-plate" ref={panel} open={editing ? true : undefined}>
      <summary>
        {editing ? `Edit your ${mealWord}` : 'Ate something else? Log your own plate'}
      </summary>
      {editing && (
        <div className="own-plate-editing">
          <p className="hint">
            Change servings with − and +, take a dish off by going below a half serving, or find
            more dishes below. Saving replaces what was logged.
          </p>
          {missing.length > 0 && (
            <p className="hint">
              Not on this menu, so left off: {missing.join(', ')}. Type it in below if you still had
              it.
            </p>
          )}
          <button type="button" className="link-button" onClick={onFinishEditing}>
            Cancel editing
          </button>
        </div>
      )}
      {justLogged && (
        <p className="logged-note" role="status">
          {justLogged} Your next plates and the Today tab count it.
        </p>
      )}
      {!editing && (
        <p className="hint">
          Line too long, or something else looked better? Add what you actually got, and it is
          logged as your {mealWord} in place of the suggestion.
        </p>
      )}
      <label className="field">
        <span className="field-label">Find a dish at {hallName}</span>
        <input
          type="search"
          value={query}
          placeholder="For example: pizza, chicken, salad"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {query.trim() !== '' && results.length === 0 && (
        <p className="hint">
          No {mealWord} dish matches “{query.trim()}”. Try a shorter word.
        </p>
      )}
      {results.length > 0 && (
        <ul className="own-plate-results" aria-label="Matching dishes">
          {results.map((dish) => {
            const problems = restrictions ? restrictionProblems(dish.item.traits, restrictions) : []
            return (
              <li key={dish.item.id}>
                <button
                  type="button"
                  className="own-plate-add"
                  onClick={() => setPicks(addPick(picks, dish))}
                >
                  <span className="own-plate-name">+ {dish.item.name}</span>
                  <span className="own-plate-detail">
                    {dish.stationName} · {formatNumber(dish.item.nutrition?.calories ?? 0)} cal per{' '}
                    {dish.item.servingSize.trim() || 'serving'}
                    {problems.length > 0 && ` · ${problems.join(', ')}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {picks.length > 0 && (
        <section className="own-plate-picked" aria-label="Your plate">
          <h3>Your plate</h3>
          <ul className="plate-parts">
            {picks.map((pick) => (
              <li key={pick.item.id}>
                <span className="plate-dish">
                  {pick.servings} × {pick.item.name}
                </span>
                <span className="plate-where">{pick.stationName}</span>
                <span className="plate-calories">
                  {formatNumber((pick.item.nutrition?.calories ?? 0) * pick.servings)} cal
                </span>
                <span className="servings-stepper">
                  <button
                    type="button"
                    className="small-button"
                    aria-label={`Less ${pick.item.name}`}
                    onClick={() => setPicks(changeServings(picks, pick.item.id, -SERVING_STEP))}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="small-button"
                    aria-label={`More ${pick.item.name}`}
                    onClick={() => setPicks(changeServings(picks, pick.item.id, SERVING_STEP))}
                  >
                    +
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="own-plate-totals">
            {formatNumber(totals.calories)} cal · {formatNumber(totals.proteinGrams)} g protein ·{' '}
            {formatNumber(totals.carbGrams)} g carbs · {formatNumber(totals.fatGrams)} g fat ·{' '}
            {formatNumber(totals.fiberGrams)} g fiber
          </p>
          <button type="button" className="primary-button" onClick={logPicks}>
            {editing ? `Save my ${mealWord}` : `Log this as my ${mealWord}`}
          </button>
        </section>
      )}

      <section className="own-plate-typed" aria-label={`Not from ${hallName}`}>
        <h3>Not from {hallName}?</h3>
        <p className="hint">
          Look up a meal from anywhere, and its calories, macros, and the rest count toward your
          day.
        </p>
        <DescribeFood
          date={menuDate}
          onAdd={logOutsideMeal}
          submitLabel={`Log it as my ${mealWord}`}
        />
      </section>

      <form className="profile-form own-plate-typed" onSubmit={logTyped} noValidate>
        <p className="hint">Or just type what you had and your best guess at the calories.</p>
        <div className="macro-row">
          <label className="field">
            <span className="field-label">What was it?</span>
            <input
              type="text"
              value={typed.name}
              placeholder="Chipotle bowl"
              onChange={(event) => setTyped({ ...typed, name: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">Calories</span>
            <input
              type="number"
              inputMode="numeric"
              value={typed.calories}
              onChange={(event) => setTyped({ ...typed, calories: event.target.value })}
            />
          </label>
        </div>
        {typedError && (
          <p className="field-error" role="alert">
            {typedError}
          </p>
        )}
        <button type="submit">Log it as my {mealWord}</button>
      </form>
    </details>
  )
}
