import type { Targets } from '../profile/targets.ts'
import { MoreNutrientList } from './FoodLabel.tsx'
import { formatMore, hedgedMore, MORE_LIST, type MoreInfo } from './moreNutrients.ts'
import {
  formatAmount,
  leftText,
  nutrientRows,
  type Nutrients,
  type NutrientRow,
} from './nutrients.ts'

const CHOLESTEROL = MORE_LIST.find((nutrient) => nutrient.key === 'cholesterolMilligrams')!
const CHOLESTEROL_LIMIT = CHOLESTEROL.daily!

/** One line with a bar: the amount eaten, its target, what is left, and how far along. */
function NutrientLine({
  label,
  amounts,
  left,
  over,
  amount,
  target,
}: {
  label: string
  amounts: string
  left: string
  over: boolean
  amount: number
  target: number
}) {
  return (
    <li className={over ? 'nutrient-over' : undefined}>
      <span>
        <span className="nutrient-name">{label}</span>{' '}
        <span className="nutrient-amounts">{amounts}</span>
      </span>
      <span className="nutrient-left">{left}</span>
      <span
        className="nutrient-bar"
        role="progressbar"
        aria-label={`${label} eaten today`}
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.round(amount)}
      >
        <span style={{ width: `${Math.min(100, (amount / target) * 100)}%` }} />
      </span>
    </li>
  )
}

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
  // Cholesterol gets its own line once something eaten today lists it.
  const cholesterol = more.more?.cholesterolMilligrams
  return (
    <div className="day-nutrients">
      <h3>Your day so far</h3>
      <ul className="nutrient-list">
        {rows.map((row) => {
          const amount = eaten[row.key]
          return (
            <NutrientLine
              key={row.key}
              label={row.label}
              amounts={`${formatAmount(row.key, amount)} of ${formatAmount(row.key, row.target)} ${targetWord(row)}`}
              left={leftText(row, amount)}
              over={row.kind !== 'goal' && amount > row.target}
              amount={amount}
              target={row.target}
            />
          )
        })}
        {cholesterol !== undefined && (
          <NutrientLine
            label="Cholesterol"
            amounts={`${hedgedMore(more, 'cholesterolMilligrams', cholesterol)} of ${formatMore('cholesterolMilligrams', CHOLESTEROL_LIMIT)} limit`}
            left={
              cholesterol > CHOLESTEROL_LIMIT
                ? `${formatMore('cholesterolMilligrams', cholesterol - CHOLESTEROL_LIMIT)} over`
                : `${formatMore('cholesterolMilligrams', CHOLESTEROL_LIMIT - cholesterol)} left`
            }
            over={cholesterol > CHOLESTEROL_LIMIT}
            amount={cholesterol}
            target={CHOLESTEROL_LIMIT}
          />
        )}
      </ul>
      <p className="hint">
        Goals are amounts to reach; limits are amounts to stay under. Labels give total sugar, so
        fruit and milk count toward the added-sugar limit here.
        {cholesterol !== undefined &&
          more.moreMissing?.includes('cholesterolMilligrams') &&
          ' ≥ means at least: something eaten today doesn’t list cholesterol.'}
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
