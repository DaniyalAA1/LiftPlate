import { useState } from 'react'
import { DINING_HALLS, findHall } from '../diningHalls.ts'
import { useLikes } from '../likes/likesContext.ts'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import { fetchMenu } from '../menuLoading.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import { OwnPlate } from '../plan/OwnPlate.tsx'
import { loggedDishes, ownPlateNutrition, typedWithoutNutrition } from '../plan/ownPlate.ts'
import { FoodNumbersForm } from './FoodForm.tsx'
import { foodFormValues, type FoodEntry } from './foodLog.ts'
import { useFoodLog } from './foodLogContext.ts'

type HallMenu =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'notAvailable' }
  | { status: 'loaded'; menu: HallDayMenu }

/**
 * For a meal saved with only its calories, as typed-in meals were before 2026-12-13. The
 * student picks the dishes from that day's menu for the exact numbers, or has them
 * estimated from what they typed.
 */
export function FillMeal({ meal }: { meal: LoggedMeal }) {
  const likes = useLikes()
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<string | null>(null)
  const [hallMenu, setHallMenu] = useState<HallMenu>({ status: 'loading' })
  if (meal.nutrients !== undefined) return null
  const mealWord = meal.mealName.toLowerCase()
  const typed = typedWithoutNutrition(meal)

  function close() {
    setOpen(false)
    setChoice(null)
  }

  async function chooseHall(hallId: string) {
    setChoice(hallId)
    setHallMenu({ status: 'loading' })
    let loaded: HallMenu
    try {
      const menu = await fetchMenu(hallId, meal.date)
      loaded = menu === null ? { status: 'notAvailable' } : { status: 'loaded', menu }
    } catch (error) {
      console.error('Could not load the menu', error)
      loaded = { status: 'failed' }
    }
    setHallMenu(loaded)
  }

  if (!open)
    return (
      <button type="button" className="fill-missing-open" onClick={() => setOpen(true)}>
        Add the rest of this {mealWord}’s nutrition
      </button>
    )

  const hallName = findHall(choice)?.shortName
  const served =
    hallMenu.status === 'loaded'
      ? hallMenu.menu.meals.find((served) => served.name === meal.mealName)
      : undefined
  return (
    <section className="fill-missing" aria-label={`Fill in your ${mealWord}`}>
      {choice === null && (
        <>
          <p>
            <strong>Where was this {mealWord} from?</strong>
          </p>
          <p className="hint">
            Pick the dining hall to find the dishes you had, with the numbers from their labels.
          </p>
          <div className="hall-choices">
            {DINING_HALLS.map((hall) => (
              <button key={hall.id} type="button" onClick={() => void chooseHall(hall.id)}>
                {hall.shortName}
              </button>
            ))}
          </div>
          {typed && (
            <button type="button" onClick={() => setChoice('estimate')}>
              Somewhere else, or just estimate it
            </button>
          )}
        </>
      )}
      {choice === 'estimate' && typed && (
        <>
          <p className="hint">
            Say what was in it, such as “grilled chicken, rice, and broccoli”. The more you say, the
            closer the estimate.
          </p>
          <FoodNumbersForm
            initial={foodFormValues(typed)}
            date={meal.date}
            submitLabel={`Save to my ${mealWord}`}
            onSubmit={(food) =>
              likes.actions.changeMeal(meal.id, {
                date: meal.date,
                mealName: meal.mealName,
                ...ownPlateNutrition([], [food]),
                dishes: loggedDishes([], [food]),
              })
            }
          />
        </>
      )}
      {hallName && hallMenu.status === 'loading' && <p role="status">Loading the menu…</p>}
      {hallName && hallMenu.status === 'failed' && (
        <p role="alert">
          The {hallName} menu could not be loaded. Check your connection and pick the hall again.
        </p>
      )}
      {hallName &&
        (hallMenu.status === 'notAvailable' ||
          (hallMenu.status === 'loaded' && served === undefined)) && (
          <p role="alert">
            The app has no {hallName} {mealWord} menu for that day.
          </p>
        )}
      {hallName && hallMenu.status === 'loaded' && served && (
        <OwnPlate
          meal={served}
          selfServeBars={hallMenu.menu.selfServeBars}
          menuDate={meal.date}
          hallName={hallName}
          // It was already eaten, so a warning now would not help.
          restrictions={null}
          editing={meal}
          onFinishEditing={close}
        />
      )}
      <div className="button-row">
        {choice !== null && (
          <button type="button" className="link-button" onClick={() => setChoice(null)}>
            Back
          </button>
        )}
        <button type="button" className="link-button" onClick={close}>
          Not now
        </button>
      </div>
    </section>
  )
}

/** The same for a snack or food saved with only its calories. */
export function FillFood({ food }: { food: FoodEntry }) {
  const foodLog = useFoodLog()
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button
        type="button"
        className="fill-missing-open"
        aria-label={`Add the rest of the nutrition for ${food.name}`}
        onClick={() => setOpen(true)}
      >
        Add the rest of its nutrition
      </button>
    )
  return (
    <section className="fill-missing" aria-label={`Fill in ${food.name}`}>
      <FoodNumbersForm
        initial={foodFormValues(food)}
        date={food.date}
        submitLabel="Save"
        onSubmit={(filled) => {
          foodLog.change(food.id, filled)
          setOpen(false)
        }}
      />
      <button type="button" className="link-button" onClick={() => setOpen(false)}>
        Not now
      </button>
    </section>
  )
}
