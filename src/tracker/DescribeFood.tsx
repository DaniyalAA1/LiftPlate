import { useState, type FormEvent } from 'react'
import { scannedFoodEntry, searchFoods, type ScannedFood } from './barcode.ts'
import { MAX_DESCRIPTION_LENGTH, type FoodEstimate } from './foodEstimate.ts'
import { foodFormValues, type NewFood } from './foodLog.ts'
import { FoodNumbersForm } from './FoodForm.tsx'
import { nutrientLine } from './nutrients.ts'

type EstimateProblem = 'not food' | 'resting' | 'busy' | 'unavailable' | 'offline'

const PROBLEM_TEXT: Record<EstimateProblem, string> = {
  'not food':
    "That doesn't look like a food or drink. Try naming what you ate, like “Chipotle chicken bowl”.",
  resting:
    'The free AI estimate is resting for about a minute (it never costs money). Label matches still show, or enter the numbers yourself.',
  busy: 'The free AI service is busy. Try again in a few seconds.',
  unavailable: "The AI estimate didn't work this time. Try again, or enter the numbers yourself.",
  offline: "Couldn't reach the internet. Check your signal, or enter the numbers yourself.",
}

async function askEstimate(description: string): Promise<FoodEstimate | EstimateProblem> {
  try {
    const response = await fetch('/api/estimate-food', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ description }),
    })
    if (response.ok) return ((await response.json()) as { estimate: FoodEstimate }).estimate
    if (response.status === 422) return 'not food'
    if (response.status === 429) return 'resting'
    if (response.status === 503) return 'busy'
    return 'unavailable'
  } catch {
    return 'offline'
  }
}

/** A choice the student can pick: the AI's estimate, or a product from the label database. */
type Choice =
  | { kind: 'estimate'; estimate: FoodEstimate }
  | { kind: 'label'; food: ScannedFood; per: 'serving' | '100 g'; entry: NewFood }

type Results = { estimate: FoodEstimate | EstimateProblem; labels: Choice[] }

function labelChoices(foods: ScannedFood[], date: string): Choice[] {
  return foods.flatMap((food): Choice[] => {
    const per = food.perServing ? 'serving' : '100 g'
    const nutrients = food.perServing ?? food.per100Grams
    const entry = nutrients ? scannedFoodEntry(food.name, nutrients, date) : null
    return entry ? [{ kind: 'label', food, per, entry }] : []
  })
}

function estimateEntry(estimate: FoodEstimate, date: string): NewFood {
  return {
    date,
    name: estimate.name,
    calories: estimate.calories,
    proteinGrams: estimate.proteinGrams,
    carbGrams: estimate.carbGrams,
    fatGrams: estimate.fatGrams,
    fiberGrams: estimate.fiberGrams,
    sugarGrams: estimate.sugarGrams,
    saturatedFatGrams: estimate.saturatedFatGrams,
    sodiumMilligrams: estimate.sodiumMilligrams,
  }
}

/**
 * "Describe it": type anything eaten anywhere, and get an AI estimate plus matching
 * products from the label database. Every number can be checked and changed before adding.
 */
export function DescribeFood({
  date,
  onAdd,
  submitLabel = 'Add food',
}: {
  date: string
  onAdd: (food: NewFood) => void
  submitLabel?: string
}) {
  const [description, setDescription] = useState('')
  const [looking, setLooking] = useState(false)
  const [results, setResults] = useState<Results | null>(null)
  const [chosen, setChosen] = useState<Choice | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function lookUp(event: FormEvent) {
    event.preventDefault()
    const text = description.trim()
    if (text === '') {
      setError('Type what you ate first, like “Fairlife Core Power chocolate”.')
      return
    }
    setError(null)
    setLooking(true)
    setChosen(null)
    // Both at once: the AI for anything, the label database for packaged brands.
    const [estimate, labels] = await Promise.all([
      askEstimate(text),
      searchFoods(text).catch(() => [] as ScannedFood[]),
    ])
    setResults({ estimate, labels: labelChoices(labels, date) })
    setLooking(false)
  }

  function add(food: NewFood, choice: Choice) {
    onAdd({ ...food, ...(choice.kind === 'estimate' ? { estimated: true } : {}) })
    setResults(null)
    setChosen(null)
    setDescription('')
  }

  const estimate = results && typeof results.estimate === 'object' ? results.estimate : null
  const problem = results && typeof results.estimate === 'string' ? results.estimate : null

  return (
    <div className="describe-food">
      <form onSubmit={lookUp} noValidate>
        <label className="field">
          <span className="field-label">Describe anything you ate</span>
          <input
            type="text"
            maxLength={MAX_DESCRIPTION_LENGTH}
            placeholder="Chipotle chicken bowl with guac, Fairlife shake…"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <span className="field-hint">
          Restaurants, bars, brands, Terabyte, homemade. Add amounts if you know them (“2 slices”).
        </span>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary-button" disabled={looking}>
          {looking ? 'Looking it up…' : 'Look it up'}
        </button>
      </form>

      {results && chosen === null && (
        <div className="describe-results" role="status">
          {estimate && (
            <ChoiceCard
              title={estimate.name}
              detail={`${estimate.amount ? `${estimate.amount} · ` : ''}${estimate.calories} cal`}
              nutrients={nutrientLine(estimateEntry(estimate, date))}
              source={
                estimate.source === 'label'
                  ? 'AI, from the published nutrition it knows. Check it against the package if you have it.'
                  : `AI estimate (${estimate.confidence} confidence).${estimate.note ? ` ${estimate.note}` : ''}`
              }
              onChoose={() => setChosen({ kind: 'estimate', estimate })}
            />
          )}
          {problem && <p className="hint">{PROBLEM_TEXT[problem]}</p>}
          {results.labels.length > 0 && (
            <>
              <h3 className="describe-heading">Exact labels from Open Food Facts</h3>
              {results.labels.map(
                (choice) =>
                  choice.kind === 'label' && (
                    <ChoiceCard
                      key={`${choice.food.barcode}-${choice.food.name}`}
                      title={choice.food.name}
                      detail={`${
                        choice.per === 'serving'
                          ? (choice.food.servingLabel ?? '1 serving')
                          : 'per 100 g'
                      } · ${choice.entry.calories} cal`}
                      nutrients={nutrientLine(choice.entry)}
                      source="Label numbers others entered in the free food database."
                      onChoose={() => setChosen(choice)}
                    />
                  ),
              )}
            </>
          )}
          {!estimate && results.labels.length === 0 && problem === null && (
            <p className="hint">Nothing found. Enter the numbers yourself below.</p>
          )}
        </div>
      )}

      {chosen && (
        <div className="describe-confirm">
          <p className="hint">
            Check the numbers and change anything that looks off, then add it.{' '}
            <button type="button" className="link-button" onClick={() => setChosen(null)}>
              Back to the matches
            </button>
          </p>
          <FoodNumbersForm
            key={chosen.kind === 'estimate' ? 'estimate' : chosen.food.barcode + chosen.food.name}
            initial={foodFormValues(
              chosen.kind === 'estimate' ? estimateEntry(chosen.estimate, date) : chosen.entry,
            )}
            date={date}
            askServings
            submitLabel={submitLabel}
            onSubmit={(food) => add(food, chosen)}
          />
        </div>
      )}
    </div>
  )
}

function ChoiceCard({
  title,
  detail,
  nutrients,
  source,
  onChoose,
}: {
  title: string
  detail: string
  nutrients: string
  source: string
  onChoose: () => void
}) {
  return (
    <div className="choice-card">
      <p className="choice-title">
        <strong>{title}</strong>
        <span className="choice-detail">{detail}</span>
      </p>
      {nutrients && <p className="split-nutrients">{nutrients}</p>}
      <p className="hint">{source}</p>
      <button type="button" className="small-button" onClick={onChoose}>
        Use this
      </button>
    </div>
  )
}
