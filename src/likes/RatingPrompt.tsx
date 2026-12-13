import { useState } from 'react'
import { formatMenuDate } from '../menuDisplay.ts'
import type { LoggedMeal } from './likesStorage.ts'
import { RatingScale } from './RatingScale.tsx'
import { Buddy } from '../fun/Buddy.tsx'

type RatingPromptProps = {
  meal: LoggedMeal
  onSave: (ratingsByDish: Record<string, number | null>) => void
  onSkip: () => void
}

/** Asks "How was lunch?" once, with a 0–10 rating for each dish on the logged plate. */
export function RatingPrompt({ meal, onSave, onSkip }: RatingPromptProps) {
  // undefined: not answered yet; null: did not eat it; a number: the rating.
  const [answers, setAnswers] = useState<Record<string, number | null | undefined>>({})
  const allAnswered = meal.dishes.every((dish) => answers[dish.name] !== undefined)

  function answer(dishName: string, value: number | null | undefined) {
    setAnswers((previous) => ({ ...previous, [dishName]: value }))
  }

  function save() {
    const ratings: Record<string, number | null> = {}
    for (const dish of meal.dishes) ratings[dish.name] = answers[dish.name] ?? null
    onSave(ratings)
  }

  return (
    <section className="rating-card" aria-labelledby="rating-heading">
      <Buddy kind="donut" side="left" />
      <h2 id="rating-heading">How was your {meal.mealName.toLowerCase()}?</h2>
      <p className="hint">
        {formatMenuDate(meal.date)}. Rate each dish so your suggestions learn what you like.
      </p>
      <ul className="rating-dishes">
        {meal.dishes.map((dish) => (
          <li key={dish.name}>
            <p className="item-name">
              {dish.name} <span className="item-serving">{dish.stationName}</span>
            </p>
            <RatingScale
              label={dish.name}
              value={answers[dish.name] ?? null}
              onChange={(rating) => answer(dish.name, rating)}
            />
            <label className="choice">
              <input
                type="checkbox"
                checked={answers[dish.name] === null}
                onChange={(event) => answer(dish.name, event.target.checked ? null : undefined)}
              />
              I didn't eat this
            </label>
          </li>
        ))}
      </ul>
      <div className="button-row">
        <button type="button" className="primary-button" disabled={!allAnswered} onClick={save}>
          Save ratings
        </button>
        <button type="button" onClick={onSkip}>
          Skip
        </button>
      </div>
      {!allAnswered && <p className="hint">Rate each dish, or mark it as not eaten.</p>}
    </section>
  )
}
