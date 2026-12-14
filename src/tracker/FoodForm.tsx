import { useState, type FormEvent } from 'react'
import {
  MAX_FOOD_CALORIES,
  readFoodForm,
  timesServings,
  type FoodFormValues,
  type NewFood,
} from './foodLog.ts'

// How much of the found amount was eaten: a whole bottle, half a bowl, two cups.
const SERVING_CHOICES = [0.5, 1, 1.5, 2, 3]

type NumberField = Exclude<keyof FoodFormValues, 'name'>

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
 * A food's name and numbers, every one editable, for typing them in or checking what was
 * found. Only the name and calories are needed.
 */
export function FoodNumbersForm({
  initial,
  date,
  submitLabel,
  askServings = false,
  onSubmit,
}: {
  initial: FoodFormValues
  date: string
  submitLabel: string
  /** Shows "How much did you have?" for a found amount, such as one bottle. */
  askServings?: boolean
  onSubmit: (food: NewFood) => void
}) {
  const [values, setValues] = useState<FoodFormValues>(initial)
  const [servings, setServings] = useState(1)
  const [error, setError] = useState<string | null>(null)

  function update(field: keyof FoodFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = readFoodForm(values, date)
    if ('error' in result) {
      setError(result.error)
      return
    }
    const food = timesServings(result.food, servings)
    // A larger entry would be dropped as damaged the next time the app opens.
    if (food.calories > MAX_FOOD_CALORIES) {
      setError(
        `That comes to ${food.calories.toLocaleString('en-US')} calories. Log at most ${MAX_FOOD_CALORIES.toLocaleString('en-US')} at a time.`,
      )
      return
    }
    setError(null)
    onSubmit(food)
  }

  const numberInput = ({ field, label }: { field: NumberField; label: string }) => (
    <label className="field" key={field}>
      <span className="field-label">{label}</span>
      <input
        type="number"
        inputMode={field === 'calories' ? 'numeric' : 'decimal'}
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
      />
    </label>
  )

  return (
    <form className="profile-form" onSubmit={handleSubmit} noValidate>
      <label className="field">
        <span className="field-label">What was it?</span>
        <input
          type="text"
          value={values.name}
          onChange={(event) => update('name', event.target.value)}
        />
      </label>
      {askServings && (
        <div className="field">
          <span className="field-label">How much did you have?</span>
          <div className="segmented serving-choices" role="group" aria-label="Servings">
            {SERVING_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={servings === choice}
                onClick={() => setServings(choice)}
              >
                ×{choice}
              </button>
            ))}
          </div>
          <span className="field-hint">
            The numbers below are for ×1; they are multiplied when added.
          </span>
        </div>
      )}
      {numberInput({ field: 'calories', label: 'Calories' })}
      <div className="macro-row">{MACRO_FIELDS.map(numberInput)}</div>
      <div className="macro-row">{MORE_FIELDS.slice(0, 2).map(numberInput)}</div>
      <div className="macro-row">{MORE_FIELDS.slice(2).map(numberInput)}</div>
      <span className="field-hint">Everything but calories is optional; blank means unknown.</span>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="primary-button">
        {submitLabel}
      </button>
    </form>
  )
}
