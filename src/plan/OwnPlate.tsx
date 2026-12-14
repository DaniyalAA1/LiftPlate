import { useEffect, useRef, useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { Meal, Station } from '../menuTypes.ts'
import type { Restrictions } from '../profile/restrictions.ts'
import { restrictionProblems } from '../profile/restrictions.ts'
import { FoodFinder } from '../foods/FoodFinder.tsx'
import { EMPTY_FOOD_FORM, foodFormValues, type NewFood } from '../tracker/foodLog.ts'
import { FoodNumbersForm } from '../tracker/FoodForm.tsx'
import { FullLabel } from '../tracker/FoodLabel.tsx'
import { nutrientLine } from '../tracker/nutrients.ts'
import {
  addPick,
  changeServings,
  loggedDishes,
  menuDishes,
  oldOutsideFood,
  ownPlateNutrition,
  picksFromLogged,
  searchDishes,
  SERVING_STEP,
  typedWithoutNutrition,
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
  // A meal typed in as only calories starts empty: its dishes are what is being looked for.
  const toFind = editing && typedWithoutNutrition(editing)
  const [starting] = useState(() => {
    if (!editing || toFind) return { picks: [], foods: [], missing: [] }
    const food = oldOutsideFood(editing)
    return food
      ? { picks: [], foods: [food], missing: [] }
      : picksFromLogged(allDishes, editing.dishes)
  })
  const { missing } = starting
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState<OwnPick[]>(starting.picks)
  const [foods, setFoods] = useState<NewFood[]>(starting.foods)
  const [justLogged, setJustLogged] = useState<string | null>(null)
  const mealWord = meal.name.toLowerCase()
  const results = searchDishes(allDishes, query)
  const nutrition = ownPlateNutrition(picks, foods)
  const panel = useRef<HTMLDetailsElement>(null)
  const plate = useRef<HTMLElement>(null)
  // On a phone the plate is far below the button, so bring it into view.
  useEffect(() => {
    if (editing) panel.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [editing])

  function logPlate() {
    const plateEaten = {
      date: menuDate,
      mealName: meal.name,
      ...nutrition,
      dishes: loggedDishes(picks, foods),
    }
    if (editing) likes.actions.changeMeal(editing.id, plateEaten)
    else likes.actions.logMeal(plateEaten)
    setPicks([])
    setFoods([])
    setQuery('')
    if (editing) {
      onFinishEditing?.()
      return
    }
    setJustLogged(`Logged your own ${mealWord}: ${formatNumber(nutrition.calories)} calories.`)
  }

  /** Puts a food from somewhere else on the plate, next to any dishes from the menu. */
  function addFood(food: NewFood) {
    setFoods((current) => [...current, food])
    setJustLogged(null)
    // The plate is above the finder, so bring its "Log this" button into view.
    requestAnimationFrame(() =>
      plate.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }),
    )
  }

  return (
    <details className="how-calculated own-plate" ref={panel} open={editing ? true : undefined}>
      <summary>
        {editing ? `Edit your ${mealWord}` : 'Ate something else? Log your own plate'}
      </summary>
      {editing && (
        <div className="own-plate-editing">
          <p className="hint">
            {toFind
              ? `You typed “${toFind.name}”, ${formatNumber(toFind.calories)} calories. Find each dish you had below, and set its servings. Saving replaces those calories with the total from the labels.`
              : 'Change servings with − and +, take a dish off by going below a half serving, or find more dishes below. Saving replaces what was logged.'}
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

      {picks.length + foods.length > 0 && (
        <section className="own-plate-picked" aria-label="Your plate" ref={plate}>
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
            {foods.map((food, index) => (
              <li key={`${index}-${food.name}`}>
                <span className="plate-dish">{food.name}</span>
                <span className="plate-where">{food.estimated ? 'estimate' : 'added by you'}</span>
                <span className="plate-calories">{formatNumber(food.calories)} cal</span>
                <span className="servings-stepper">
                  <button
                    type="button"
                    className="small-button"
                    aria-label={`Remove ${food.name}`}
                    onClick={() => setFoods(foods.filter((_, other) => other !== index))}
                  >
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="own-plate-totals">
            {formatNumber(nutrition.calories)} cal · {nutrientLine(nutrition.nutrients)}
          </p>
          <FullLabel core={nutrition.nutrients} info={nutrition} name={`your ${mealWord}`} />
          <button type="button" className="primary-button" onClick={logPlate}>
            {editing ? `Save my ${mealWord}` : `Log this as my ${mealWord}`}
          </button>
        </section>
      )}

      <section className="own-plate-typed" aria-label={`Not from ${hallName}`}>
        <h3>Not from {hallName}?</h3>
        <p className="hint">
          Find any food, restaurant, or brand, and it joins your plate with all of its nutrition.
        </p>
        <FoodFinder date={menuDate} onAdd={addFood} submitLabel={`Add to my ${mealWord}`} />
        <details className="full-label">
          <summary>Know the numbers? Enter them</summary>
          <FoodNumbersForm
            key={foods.length}
            initial={toFind && foods.length === 0 ? foodFormValues(toFind) : EMPTY_FOOD_FORM}
            date={menuDate}
            submitLabel={`Add to my ${mealWord}`}
            onSubmit={addFood}
          />
        </details>
      </section>
    </details>
  )
}
