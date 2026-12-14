import { Fragment } from 'react'
import type { LoggedMeal } from '../likes/likesStorage.ts'
import type { DayPlan } from './dayPlan.ts'
import { FillFood, FillMeal } from './FillMissing.tsx'
import type { FoodEntry } from './foodLog.ts'
import { FoodLabel, FullLabel } from './FoodLabel.tsx'
import { nutrientLine, NUTRIENT_KEYS } from './nutrients.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')
// Smaller gaps between the plan and the target are not worth a note.
const NOTICEABLE_CALORIES = 25

function dishNames(meal: LoggedMeal): string {
  return meal.dishes.map((dish) => dish.name).join(', ')
}

/** The day's meals and snacks, eaten and still to come, with their calories. */
export function DaySplit({
  plan,
  adjustStyleLabel,
  onRemoveFood,
}: {
  plan: DayPlan
  adjustStyleLabel: string
  onRemoveFood: (id: string) => void
}) {
  const gap = plan.dayTotal - plan.target
  const mealsToCome = plan.meals.some((meal) => meal.status === 'planned')
  return (
    <div className="day-split">
      <h3>How your day splits</h3>
      <ul className="eaten-list">
        {plan.meals.map((meal) => (
          <Fragment key={meal.mealName}>
            <li className={`split-${meal.status}`}>
              <span className="eaten-name">
                <strong>{meal.mealName}</strong>{' '}
                <span className="split-status">
                  {meal.status === 'eaten' ? '· eaten' : '· still to come'}
                  {meal.status === 'eaten' &&
                    meal.meal.dishes.some((dish) => dish.food?.estimated) &&
                    ' · estimate'}
                </span>
                {meal.status === 'eaten' && (
                  <span className="split-dishes">{dishNames(meal.meal)}</span>
                )}
                <span className="split-nutrients">
                  {meal.status === 'planned'
                    ? `Aims for about ${nutrientLine({
                        proteinGrams: meal.budget.proteinGrams,
                        carbGrams: meal.budget.carbGrams,
                        fatGrams: meal.budget.fatGrams,
                        fiberGrams: meal.budget.fiberGrams,
                      })}, with at most ${nutrientLine({ sodiumMilligrams: meal.budget.sodiumGoalMilligrams })}`
                    : meal.nutrients === null
                      ? 'Only calories were saved for this meal.'
                      : nutrientLine(meal.nutrients)}
                </span>
                {meal.status === 'eaten' && meal.nutrients !== null && (
                  <FullLabel
                    core={meal.nutrients}
                    info={meal.meal}
                    name={meal.mealName.toLowerCase()}
                  />
                )}
              </span>
              <span className="eaten-calories">
                {meal.status === 'planned' && 'about '}
                {formatNumber(meal.calories)} cal
              </span>
            </li>
            {meal.status === 'eaten' && meal.nutrients === null && (
              <li className="fill-missing-row">
                <FillMeal meal={meal.meal} />
              </li>
            )}
          </Fragment>
        ))}
        <li className="split-snacks-heading">
          <span className="eaten-name">
            <strong>Snacks and other food</strong>
          </span>
          <span className="eaten-calories">{formatNumber(plan.foodCalories)} cal</span>
        </li>
        {plan.foods.length === 0 && plan.snacksStillPlanned === 0 && (
          <li className="split-food">
            <span className="eaten-name hint">None yet</span>
          </li>
        )}
        {plan.foods.map((food) => (
          <FoodRow key={food.id} food={food} onRemove={onRemoveFood} />
        ))}
        {plan.snacksStillPlanned > 0 && (
          <li className="split-food split-planned">
            <span className="eaten-name">Usual snacks still to come</span>
            <span className="eaten-calories">
              about {formatNumber(plan.snacksStillPlanned)} cal
            </span>
          </li>
        )}
      </ul>
      <p className="split-total">
        Your day adds up to about <strong>{formatNumber(plan.dayTotal)}</strong> of{' '}
        {formatNumber(plan.target)} calories.
        {Math.abs(gap) >= NOTICEABLE_CALORIES &&
          ` That's ${formatNumber(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}${
            mealsToCome
              ? `: your profile is set to “${adjustStyleLabel}”, and no meal goes below 400 calories or far above its usual size.`
              : '.'
          }`}
      </p>
    </div>
  )
}

export function FoodRow({ food, onRemove }: { food: FoodEntry; onRemove?: (id: string) => void }) {
  const caloriesOnly = !NUTRIENT_KEYS.some((key) => food[key] !== null && food[key] !== undefined)
  return (
    <>
      <li className="split-food">
        <span className="eaten-name">
          {food.name}
          {food.usualSnack && <span className="usual-label"> · usual snack</span>}
          {food.estimated && <span className="usual-label"> · estimate</span>}
          <span className="split-nutrients">
            {caloriesOnly ? 'Calories only' : nutrientLine(food)}
          </span>
          {!caloriesOnly && <FoodLabel food={food} />}
        </span>
        <span className="eaten-calories">{formatNumber(food.calories)} cal</span>
        {onRemove && (
          <button
            type="button"
            className="small-button"
            aria-label={`Remove ${food.name}`}
            onClick={() => onRemove(food.id)}
          >
            Remove
          </button>
        )}
      </li>
      {caloriesOnly && food.calories > 0 && (
        <li className="fill-missing-row">
          <FillFood food={food} />
        </li>
      )}
    </>
  )
}
