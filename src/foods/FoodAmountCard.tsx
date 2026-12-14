import { useState } from 'react'
import { FoodNumbersForm } from '../tracker/FoodForm.tsx'
import { foodFormValues, tooBigToLog, type NewFood } from '../tracker/foodLog.ts'
import { FoodLabel } from '../tracker/FoodLabel.tsx'
import { nutrientLine } from '../tracker/nutrients.ts'
import { fillFromSimilar, type FoodDatabase } from './foodDatabase.ts'
import { foundFoodEntry, type FoundFood } from './foundFood.ts'

const MAX_COUNT = 2000
const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/**
 * A food that was found: how much was eaten, all of its numbers for that amount, and the
 * button that logs it.
 */
export function FoodAmountCard({
  food,
  database,
  date,
  submitLabel,
  startingCount = 1,
  onAdd,
  onBack,
}: {
  food: FoundFood
  /** For the numbers the food's own label leaves out. Null when it could not load. */
  database: FoodDatabase | null
  date: string
  submitLabel: string
  startingCount?: number
  onAdd: (food: NewFood) => void
  onBack: () => void
}) {
  const [portionIndex, setPortionIndex] = useState(0)
  const [count, setCount] = useState(String(startingCount))
  const [editing, setEditing] = useState(false)

  const portion = food.portions[portionIndex]
  const number = Number(count)
  const sensible = count.trim() !== '' && number > 0 && number <= MAX_COUNT
  const entry = sensible ? foundFoodEntry(food, portion, number, date) : null
  const filled =
    entry === null || database === null
      ? { food: entry, similarTo: null }
      : fillFromSimilar(entry, database, food.like)
  const eaten = filled.food
  const problem =
    eaten === null ? `Enter an amount from 0.1 to ${formatNumber(MAX_COUNT)}.` : tooBigToLog(eaten)

  function choosePortion(index: number) {
    // "2 slices" becomes "100 grams", not "2 grams".
    const perGram = food.portions[index].label === '1 gram'
    setCount(perGram ? String(Math.max(1, Math.round(portion.factor * 100))) : '1')
    setPortionIndex(index)
  }

  if (editing && eaten !== null) {
    return (
      <div className="describe-confirm">
        <button type="button" className="link-button" onClick={() => setEditing(false)}>
          Back to {food.name}
        </button>
        <FoodNumbersForm
          initial={foodFormValues(eaten)}
          date={date}
          submitLabel={submitLabel}
          onSubmit={onAdd}
        />
      </div>
    )
  }

  return (
    <section className="found-food" aria-label="Chosen food">
      <p className="found-food-name">{food.name}</p>
      <p className="hint">{food.sourceNote}</p>
      <div className="amount-row">
        <label className="field">
          <span className="field-label">How many?</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </label>
        {food.portions.length > 1 ? (
          <label className="field">
            <span className="field-label">Of what size?</span>
            <select
              value={portionIndex}
              onChange={(event) => choosePortion(Number(event.target.value))}
            >
              {food.portions.map((option, index) => (
                <option key={option.label} value={index}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="amount-unit">× {portion.label}</p>
        )}
      </div>
      {eaten && (
        <>
          <p className="found-food-numbers">
            {formatNumber(eaten.calories)} cal · {nutrientLine(eaten)}
          </p>
          {eaten.estimated && food.source !== 'estimate' && filled.similarTo && (
            <p className="hint">
              Its label leaves some of these out, so they are estimated from “{filled.similarTo}”.
            </p>
          )}
          <FoodLabel food={eaten} />
        </>
      )}
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <div className="found-food-actions">
        <button
          type="button"
          className="primary-button"
          disabled={problem !== null}
          onClick={() => eaten && onAdd(eaten)}
        >
          {submitLabel}
        </button>
        <button type="button" className="small-button" onClick={() => setEditing(true)}>
          Edit the numbers
        </button>
        <button type="button" className="small-button" onClick={onBack}>
          Back
        </button>
      </div>
    </section>
  )
}
