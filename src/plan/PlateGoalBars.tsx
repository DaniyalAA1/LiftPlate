import type { MealBudget, Plate } from './plateBuilder.ts'
import { plateGoals } from './plateGoals.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

/** A plate's numbers as bars filling toward this meal's goals and limits. */
export function PlateGoalBars({ plate, budget }: { plate: Plate; budget: MealBudget }) {
  return (
    <ul className="plate-goals" aria-label="Against this meal's goals">
      {plateGoals(plate, budget).map((goal) => (
        <li key={goal.label} className={`plate-goal plate-goal-${goal.standing}`}>
          <span className="plate-goal-head">
            <span>{goal.label}</span>
            <span className="plate-goal-words">{goal.words}</span>
          </span>
          <span className="plate-goal-amount">
            <strong>{formatNumber(goal.amount)}</strong> of {formatNumber(goal.target)}
            {goal.unit}
          </span>
          <span className="plate-goal-bar" aria-hidden="true">
            <span
              style={{
                width: `${goal.target > 0 ? Math.min(100, (goal.amount / goal.target) * 100) : 0}%`,
              }}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}
