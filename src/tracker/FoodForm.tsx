import { useState, type FormEvent } from 'react'
import { askEstimate, estimatedFood } from '../foods/askEstimate.ts'
import { CORE_KEYS } from '../foods/foodAmounts.ts'
import { fillFromSimilar } from '../foods/foodDatabase.ts'
import { completeFood, loadFoodDatabase } from '../foods/foodDatabaseDownload.ts'
import { foundFoodEntry } from '../foods/foundFood.ts'
import {
  foodFormValues,
  readFoodForm,
  tooBigToLog,
  type FoodFormValues,
  type NewFood,
} from './foodLog.ts'
import { MORE_KEYS, MORE_LIST, type MoreKey } from './moreNutrients.ts'

type NumberField = Exclude<keyof FoodFormValues, 'name' | 'more' | 'moreEstimated'>

const MACRO_FIELDS: { field: NumberField; label: string }[] = [
  { field: 'proteinGrams', label: 'Protein (g)' },
  { field: 'carbGrams', label: 'Carbs (g)' },
  { field: 'fatGrams', label: 'Fat (g)' },
]

const MORE_FIELDS: { field: NumberField; label: string }[] = [
  { field: 'fiberGrams', label: 'Fiber (g)' },
  { field: 'sugarGrams', label: 'Sugar (g)' },
  { field: 'saturatedFatGrams', label: 'Sat. fat (g)' },
  { field: 'sodiumMilligrams', label: 'Sodium (mg)' },
]

/**
 * The typed food with its blanks filled in: from the closest food in the database, or from
 * the AI when nothing there is close. Says where they came from, or null if neither worked.
 */
async function fillBlanks(food: NewFood): Promise<{ food: NewFood; from: string } | null> {
  const database = await loadFoodDatabase()
  if (database) {
    const { food: filled, similarTo } = fillFromSimilar(food, database)
    if (similarTo) return { food: filled, from: `“${similarTo}”` }
  }
  const estimate = await askEstimate(food.name)
  if (typeof estimate === 'string' || estimate.calories <= 0) return null
  const found = estimatedFood(estimate)
  const sized = foundFoodEntry(
    found,
    { label: '', factor: food.calories / estimate.calories },
    1,
    food.date,
  )
  const filled: NewFood = { ...food, estimated: true }
  for (const key of CORE_KEYS) filled[key] = food[key] ?? sized[key] ?? null
  return { food: await completeFood(filled, found.like), from: 'an AI estimate' }
}

/**
 * A food's name and numbers, every one editable, for typing them in or checking what was
 * found. Only the name and calories are needed: blanks are filled in from a similar food,
 * and shown before anything is logged.
 */
export function FoodNumbersForm({
  initial,
  date,
  submitLabel,
  onSubmit,
}: {
  initial: FoodFormValues
  date: string
  submitLabel: string
  onSubmit: (food: NewFood) => void
}) {
  const [values, setValues] = useState<FoodFormValues>(initial)
  const [error, setError] = useState<string | null>(null)
  const [filling, setFilling] = useState(false)
  const [filledNote, setFilledNote] = useState<string | null>(null)
  const [estimated, setEstimated] = useState(false)

  function update(field: NumberField | 'name', value: string) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function updateMore(key: MoreKey, value: string) {
    setValues((current) => ({
      ...current,
      more: { ...current.more, [key]: value },
      moreEstimated: current.moreEstimated.filter((other) => other !== key),
    }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = readFoodForm(values, date)
    const problem = 'error' in result ? result.error : tooBigToLog(result.food)
    if ('error' in result || problem !== null) {
      setError(problem)
      return
    }
    setError(null)
    const { food } = result
    const blank =
      CORE_KEYS.some((key) => food[key] === null) ||
      MORE_KEYS.every((key) => food.more?.[key] === undefined)
    // Filled in once, then whatever the student leaves is what they mean.
    if (blank && filledNote === null && food.calories > 0) {
      setFilling(true)
      const filled = await fillBlanks(food)
      setFilling(false)
      if (filled === null) {
        setFilledNote(
          'The blanks couldn’t be filled in right now. Add any you know, or tap again to log it as it is.',
        )
        return
      }
      setValues(foodFormValues(filled.food))
      setEstimated(filled.food.estimated === true)
      setFilledNote(
        `Blanks filled in from ${filled.from}, sized to your ${food.calories.toLocaleString('en-US')} calories. Change anything that looks off, then tap again to log it.`,
      )
      return
    }
    onSubmit({ ...food, ...(estimated ? { estimated: true } : {}) })
  }

  const numberInput = ({ field, label }: { field: NumberField; label: string }) => (
    <label className="field" key={field}>
      <span className="field-label">{label}</span>
      <input
        type="number"
        inputMode={field === 'calories' ? 'numeric' : 'decimal'}
        step="any"
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
      />
    </label>
  )

  return (
    <form className="profile-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
      <label className="field">
        <span className="field-label">What was it?</span>
        <input
          type="text"
          value={values.name}
          onChange={(event) => update('name', event.target.value)}
        />
      </label>
      {numberInput({ field: 'calories', label: 'Calories' })}
      <div className="macro-row">{MACRO_FIELDS.map(numberInput)}</div>
      <div className="macro-row">{MORE_FIELDS.slice(0, 2).map(numberInput)}</div>
      <div className="macro-row">{MORE_FIELDS.slice(2).map(numberInput)}</div>
      <details className="full-label">
        <summary>Vitamins, minerals, and the rest</summary>
        <div className="more-fields">
          {MORE_LIST.map(({ key, label, unit }) => (
            <label className="field" key={key}>
              <span className="field-label">
                {label} ({unit})
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={values.more[key] ?? ''}
                onChange={(event) => updateMore(key, event.target.value)}
              />
            </label>
          ))}
        </div>
      </details>
      <span className="field-hint">
        Leave blank what you don’t know, and it is filled in from a similar food.
      </span>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {filledNote && (
        <p className="logged-note" role="status">
          {filledNote}
        </p>
      )}
      <button type="submit" className="primary-button" disabled={filling}>
        {filling ? 'Filling in the rest…' : submitLabel}
      </button>
    </form>
  )
}
