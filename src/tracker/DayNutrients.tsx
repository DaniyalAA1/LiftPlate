import type { Targets } from '../profile/targets.ts'
import { MoreNutrientList } from './FoodLabel.tsx'
import type { MoreInfo } from './moreNutrients.ts'
import {
  formatAmount,
  leftText,
  nutrientRows,
  type Nutrients,
  type NutrientRow,
} from './nutrients.ts'

function targetWord(row: NutrientRow): string {
  if (row.kind === 'goal') return 'goal'
  if (row.kind === 'limit') return 'limit'
  return 'target'
}

/**
 * Every nutrient eaten so far today against the day's target, with what is left, so the
 * student can see more than calories.
 */
export function DayNutrients({
  eaten,
  targets,
  missingDetails,
  more,
}: {
  eaten: Nutrients
  /** Vitamins, minerals, and the rest of everything eaten today. */
  more: MoreInfo
  targets: Targets
  missingDetails: string[]
}) {
  const rows = nutrientRows(targets)
  return (
    <div className="day-nutrients">
      <h3>Your day so far</h3>
      <ul className="nutrient-list">
        {rows.map((row) => {
          const amount = eaten[row.key]
          const over = row.kind !== 'goal' && amount > row.target
          return (
            <li key={row.key} className={over ? 'nutrient-over' : undefined}>
              <span>
                <span className="nutrient-name">{row.label}</span>{' '}
                <span className="nutrient-amounts">
                  {formatAmount(row.key, amount)} of {formatAmount(row.key, row.target)}{' '}
                  {targetWord(row)}
                </span>
              </span>
              <span className="nutrient-left">{leftText(row, amount)}</span>
              <span
                className="nutrient-bar"
                role="progressbar"
                aria-label={`${row.label} eaten today`}
                aria-valuemin={0}
                aria-valuemax={Math.round(row.target)}
                aria-valuenow={Math.round(amount)}
              >
                <span style={{ width: `${Math.min(100, (amount / row.target) * 100)}%` }} />
              </span>
            </li>
          )
        })}
      </ul>
      <p className="hint">
        Goals are amounts to reach; limits are amounts to stay under. Labels give total sugar, so
        fruit and milk count toward the added-sugar limit here.
      </p>
      {missingDetails.length > 0 && (
        <p className="hint">
          Some numbers aren’t on the label for: {missingDetails.join(', ')}. The totals above may be
          a little low.
        </p>
      )}
      {more.more && (
        <details className="full-label">
          <summary>Vitamins, minerals, and the rest</summary>
          <MoreNutrientList info={more} />
          <p className="hint">
            Compared with the FDA’s daily amounts for adults (the NIH’s for omega-3). Dining hall
            labels leave out most vitamins.
          </p>
        </details>
      )}
    </div>
  )
}
