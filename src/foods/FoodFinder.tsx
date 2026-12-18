import { useDeferredValue, useMemo, useState, type FormEvent } from 'react'
import { MAX_DESCRIPTION_LENGTH } from '../tracker/foodEstimate.ts'
import type { NewFood } from '../tracker/foodLog.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { matchSavedFoods, savedFoodDetail, savedFoodEntry } from '../tracker/savedFoods.ts'
import { askEstimate, estimatedFood, PROBLEM_TEXT, type EstimateProblem } from './askEstimate.ts'
import { searchBrands } from './brandFoods.ts'
import { chipotleFood, chipotleMeal, mentionsChipotle, type ChipotleMeal } from './chipotle.ts'
import { ChipotleBuilder } from './ChipotleBuilder.tsx'
import { FoodAmountCard } from './FoodAmountCard.tsx'
import { searchDatabase } from './foodDatabase.ts'
import type { FoundFood } from './foundFood.ts'
import { useFoodDatabase } from './useFoodDatabase.ts'

const RESULTS_SHOWN = 8
const SHORTEST_SEARCH = 2
// "2 eggs" means two of them, but "12 oz coke" does not mean twelve.
const COUNT_FIRST =
  /^(\d+(?:\.\d+)?)\s+(?!(?:oz|ounces?|fl|g|grams?|ml|cups?|in|inch|lbs?)\b)[a-z]/i
const MAX_COUNT_TYPED = 20

type Online = { brands: FoundFood[]; estimate: FoundFood | null; problem: EstimateProblem | null }

function countIn(text: string): number {
  const count = Number(COUNT_FIRST.exec(text.trim())?.[1] ?? 1)
  return count > 0 && count <= MAX_COUNT_TYPED ? count : 1
}

/**
 * Finds anything the student ate. Matches from the database inside the app show while they
 * type; "Look it up" also searches every packaged brand online and asks the AI.
 */
export function FoodFinder({
  date,
  onAdd,
  submitLabel = 'Add food',
}: {
  date: string
  onAdd: (food: NewFood) => void
  submitLabel?: string
}) {
  const { database, status, load } = useFoodDatabase()
  const [description, setDescription] = useState('')
  const [looking, setLooking] = useState(false)
  const [online, setOnline] = useState<Online | null>(null)
  const [chosen, setChosen] = useState<FoundFood | null>(null)
  const [meal, setMeal] = useState<ChipotleMeal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const savedFoods = useFoodLog().saved

  const typed = useDeferredValue(description.trim())
  const savedMatches = matchSavedFoods(savedFoods, typed)
  const matches = useMemo(
    () =>
      database === null || typed.length < SHORTEST_SEARCH
        ? []
        : searchDatabase(database, typed, RESULTS_SHOWN),
    [database, typed],
  )
  const builtMeal = mentionsChipotle(typed) ? chipotleMeal(typed) : null
  const builtFood = builtMeal && chipotleFood(builtMeal)

  function change(text: string) {
    setDescription(text)
    setOnline(null)
    setError(null)
    if (status === 'not asked' || status === 'failed') void load()
  }

  async function lookUp(event: FormEvent) {
    event.preventDefault()
    const text = description.trim()
    if (text === '') {
      setError('Type what you ate first, like “turkey sandwich” or “Fairlife Core Power”.')
      return
    }
    setError(null)
    setLooking(true)
    const [brands, estimate] = await Promise.all([searchBrands(text), askEstimate(text), load()])
    const known = typeof estimate === 'object'
    setOnline({
      brands,
      estimate: known ? estimatedFood(estimate) : null,
      problem: known ? null : estimate,
    })
    setLooking(false)
  }

  function finish(food: NewFood) {
    onAdd(food)
    setChosen(null)
    setMeal(null)
    setOnline(null)
    setDescription('')
  }

  const building = meal && chipotleFood(meal)
  const picked = building ?? chosen
  if (meal !== null || picked !== null) {
    return (
      <div className="describe-food">
        {meal && <ChipotleBuilder meal={meal} onChange={setMeal} />}
        {picked ? (
          <FoodAmountCard
            food={picked}
            database={database}
            date={date}
            submitLabel={submitLabel}
            startingCount={meal ? 1 : countIn(description)}
            onAdd={finish}
            onBack={() => {
              setChosen(null)
              setMeal(null)
            }}
          />
        ) : (
          <p className="hint">Add at least one ingredient above.</p>
        )}
      </div>
    )
  }

  const nothing =
    online !== null &&
    online.brands.length === 0 &&
    online.estimate === null &&
    matches.length === 0 &&
    savedMatches.length === 0 &&
    builtFood === null

  return (
    <div className="describe-food">
      <form onSubmit={lookUp} noValidate>
        <label className="field">
          <span className="field-label">What did you eat?</span>
          <input
            type="search"
            maxLength={MAX_DESCRIPTION_LENGTH}
            placeholder="Chipotle chicken burrito, banana…"
            autoComplete="off"
            value={description}
            onFocus={() => void load()}
            onChange={(event) => change(event.target.value)}
          />
        </label>
        <span className="field-hint">
          Any food, restaurant, or brand. Matches show as you type, with all of their nutrition.
        </span>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {status === 'loading' && typed !== '' && (
          <p className="hint" role="status">
            Getting the food list (only the first time)…
          </p>
        )}
        {status === 'failed' && (
          <p className="hint">
            The food list couldn’t load. Check your signal, or tap “Look it up” to try again.
          </p>
        )}
        {savedMatches.length > 0 && (
          <ul className="own-plate-results" aria-label="From My snacks">
            {savedMatches.map((food) => (
              <li key={food.id}>
                <button
                  type="button"
                  className="own-plate-add"
                  onClick={() => finish(savedFoodEntry(food, date))}
                >
                  <span className="own-plate-name">★ {food.name}</span>
                  <span className="own-plate-detail">{savedFoodDetail(food)} · My snacks</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {(matches.length > 0 || builtFood) && (
          <ul className="own-plate-results" aria-label="Matching foods">
            {builtFood && (
              <FoundRow
                food={builtFood}
                detail="add or remove ingredients"
                onChoose={() => setMeal(builtMeal)}
              />
            )}
            {matches.map((food) => (
              <FoundRow key={food.id} food={food} onChoose={() => setChosen(food)} />
            ))}
          </ul>
        )}
        <button type="submit" className="primary-button" disabled={looking}>
          {looking
            ? 'Looking it up…'
            : matches.length > 0 || builtFood
              ? 'Not here? Search every brand'
              : 'Look it up'}
        </button>
      </form>

      {online && (
        <div className="describe-results" role="status">
          {online.brands.length > 0 && (
            <>
              <h3 className="describe-heading">Package labels</h3>
              <ul className="own-plate-results" aria-label="Package labels">
                {online.brands.map((food) => (
                  <FoundRow key={food.id} food={food} onChoose={() => setChosen(food)} />
                ))}
              </ul>
            </>
          )}
          {online.estimate && (
            <>
              <h3 className="describe-heading">Can’t find it? Use an estimate</h3>
              <ul className="own-plate-results" aria-label="Estimate">
                <FoundRow food={online.estimate} onChoose={() => setChosen(online.estimate)} />
              </ul>
            </>
          )}
          {online.problem && <p className="hint">{PROBLEM_TEXT[online.problem]}</p>}
          {nothing && online.problem === null && (
            <p className="hint">Nothing found. Enter the numbers yourself below.</p>
          )}
        </div>
      )}
    </div>
  )
}

function FoundRow({
  food,
  detail,
  onChoose,
}: {
  food: FoundFood
  detail?: string
  onChoose: () => void
}) {
  const [portion] = food.portions
  const calories = Math.round(food.amounts.calories * portion.factor).toLocaleString('en-US')
  return (
    <li>
      <button type="button" className="own-plate-add" onClick={onChoose}>
        <span className="own-plate-name">{food.name}</span>
        <span className="own-plate-detail">
          {calories} cal · {detail ?? portion.label} · {food.sourceNote}
        </span>
      </button>
    </li>
  )
}
