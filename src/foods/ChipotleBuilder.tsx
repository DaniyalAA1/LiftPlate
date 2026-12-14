import { INGREDIENTS, type ChipotleMeal, type Ingredient } from './chipotle.ts'

const STEP = 0.5
const MAX_PORTIONS = 4

/** What is in a Chipotle meal, each with − and +, so it matches what was really ordered. */
export function ChipotleBuilder({
  meal,
  onChange,
}: {
  meal: ChipotleMeal
  onChange: (meal: ChipotleMeal) => void
}) {
  function change(id: string, step: number) {
    const count = Math.min(MAX_PORTIONS, Math.max(0, (meal.build[id] ?? 0) + step))
    onChange({ ...meal, build: { ...meal.build, [id]: count } })
  }
  const row = (item: Ingredient) => {
    const count = meal.build[item.id] ?? 0
    return (
      <li key={item.id}>
        <span className="plate-dish">
          {count > 0 && `${count} × `}
          {item.name}
        </span>
        <span className="plate-where">
          {item.portion === '1' ? '' : `${item.portion} · `}
          {item.amounts.calories} cal
        </span>
        <span className="servings-stepper">
          {count > 0 && (
            <button
              type="button"
              className="small-button"
              aria-label={`Less ${item.name}`}
              onClick={() => change(item.id, -STEP)}
            >
              −
            </button>
          )}
          {/* The first tap on something left out adds a whole portion. */}
          <button
            type="button"
            className="small-button"
            aria-label={`More ${item.name}`}
            onClick={() => change(item.id, count === 0 ? 1 : STEP)}
          >
            +
          </button>
        </span>
      </li>
    )
  }
  const isIn = (item: Ingredient) => (meal.build[item.id] ?? 0) > 0
  return (
    <fieldset className="chipotle-builder">
      <legend>What was in it?</legend>
      <ul className="plate-parts">{INGREDIENTS.filter(isIn).map(row)}</ul>
      <details className="full-label">
        <summary>Add guac, sour cream, or something else</summary>
        <ul className="plate-parts">{INGREDIENTS.filter((item) => !isIn(item)).map(row)}</ul>
      </details>
    </fieldset>
  )
}
