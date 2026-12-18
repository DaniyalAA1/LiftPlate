import { useState } from 'react'
import type { FoodEntry, NewFood } from './foodLog.ts'
import { useFoodLog } from './foodLogContext.ts'
import { isSaved, savedFoodDetail, savedFoodEntry, savedFoodsByUse } from './savedFoods.ts'

/**
 * One-tap buttons for the snacks the student saved, the most used first. "Edit" shows a
 * remove button on each. Empty, it says how to save one.
 */
export function MySnacks({ today, onAdd }: { today: string; onAdd: (food: NewFood) => void }) {
  const foodLog = useFoodLog()
  const [editing, setEditing] = useState(false)
  const foods = savedFoodsByUse(foodLog.saved, foodLog.entries, today)

  if (foods.length === 0) {
    return (
      <p className="hint my-snacks-empty">
        Have the same snacks often? After you add one, tap “Save to My snacks” and it waits here for
        one tap next time.
      </p>
    )
  }

  return (
    <div className="field my-snacks">
      <div className="my-snacks-heading">
        <span className="field-label" id="my-snacks-label">
          My snacks
        </span>
        <button
          type="button"
          className="link-button"
          aria-pressed={editing}
          onClick={() => setEditing((current) => !current)}
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      <ul className="recent-foods my-snacks-list" aria-labelledby="my-snacks-label">
        {foods.map((food) => (
          <li key={food.id}>
            {editing ? (
              <button
                type="button"
                className="small-button my-snack-remove"
                aria-label={`Remove ${food.name} from My snacks`}
                onClick={() => foodLog.unsave(food.id)}
              >
                ✕ {food.name}
              </button>
            ) : (
              <button
                type="button"
                className="small-button my-snack"
                onClick={() => onAdd(savedFoodEntry(food, today))}
              >
                <span className="my-snack-name">{food.name}</span>
                <span className="my-snack-detail">{savedFoodDetail(food)}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Saves a food just added to My snacks, and says so. */
export function SaveToMySnacks({ food }: { food: FoodEntry | NewFood }) {
  const foodLog = useFoodLog()
  const [result, setResult] = useState<'saved' | 'refused' | null>(null)
  if (result === 'refused') {
    return (
      <span className="field-error" role="alert">
        Couldn’t save: this browser refused storage.
      </span>
    )
  }
  if (result === 'saved' || isSaved(foodLog.saved, food.name)) {
    return <span className="saved-mark">★ In My snacks</span>
  }
  return (
    <button
      type="button"
      className="small-button"
      onClick={() => setResult(foodLog.save(food) ? 'saved' : 'refused')}
    >
      ☆ Save to My snacks
    </button>
  )
}
