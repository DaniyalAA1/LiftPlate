// Every nutrient a plate brings, and where the day would land if the student ate it: the
// main ones against the day's targets, then cholesterol, vitamins, minerals, and the rest
// against their daily amounts, with estimates marked.

import type { Targets } from '../profile/targets.ts'
import {
  addMore,
  formatMore,
  hasAtLeast,
  hedgedMore,
  MORE_LIST,
  type MoreInfo,
  type MoreNutrient,
} from '../tracker/moreNutrients.ts'
import {
  addNutrients,
  formatAmount,
  leftText,
  nutrientRows,
  type NutrientRow,
  type Nutrients,
} from '../tracker/nutrients.ts'

export type DayBefore = {
  /** Eaten today at other meals and snacks. */
  eaten: Nutrients
  /** The vitamins, minerals, and the rest of what was eaten today at other meals and snacks. */
  eatenMore: MoreInfo
  targets: Targets
}

const percent = (amount: number, target: number) =>
  target > 0 ? `${Math.round((amount / target) * 100)}%` : ''

function MainRow({ row, plate, day }: { row: NutrientRow; plate: number; day: number }) {
  const over = row.kind !== 'goal' && day > row.target
  return (
    <li className={over ? 'nutrient-over' : undefined}>
      <span>
        <strong>{row.label}</strong> +{formatAmount(row.key, plate)}
        <span className="nutrient-amounts">
          {' '}
          · day {formatAmount(row.key, day)} of {formatAmount(row.key, row.target)} (
          {percent(day, row.target)})
        </span>
      </span>
      <span className="nutrient-left">{leftText(row, day)}</span>
    </li>
  )
}

// More nutrients than this not listed are summed up in words rather than named one by one.
const MOST_NAMED_MISSING = 8

/** Where a day with a daily amount ends up: what is left of a limit, or how far a goal got. */
function dayWords(nutrient: MoreNutrient, day: number): string {
  const { daily, kind } = nutrient
  if (daily === undefined) return ''
  if (kind === 'limit') {
    return day > daily
      ? `${formatMore(nutrient.key, day - daily)} over`
      : `${formatMore(nutrient.key, daily - day)} left`
  }
  return day >= daily ? 'goal reached' : `${formatMore(nutrient.key, daily - day)} to go`
}

function MoreRow({
  nutrient,
  plate,
  day,
}: {
  nutrient: MoreNutrient
  plate: MoreInfo
  day: MoreInfo
}) {
  const plateAmount = plate.more?.[nutrient.key]
  const dayAmount = day.more?.[nutrient.key]
  if (plateAmount === undefined || dayAmount === undefined) return null
  // Caffeine or alcohol at 0 says nothing; a vitamin at 0 is worth knowing.
  if (nutrient.kind !== 'goal' && dayAmount < 0.05) return null
  const { daily } = nutrient
  const over = nutrient.kind === 'limit' && daily !== undefined && dayAmount > daily
  return (
    <li className={over ? 'nutrient-over' : undefined}>
      <span>
        <strong>{nutrient.label}</strong> +{hedgedMore(plate, nutrient.key, plateAmount)}
        <span className="nutrient-amounts">
          {' '}
          · day {formatMore(nutrient.key, dayAmount)}
          {daily !== undefined &&
            ` of ${formatMore(nutrient.key, daily)}${nutrient.kind === 'limit' ? ' limit' : ''} (${percent(dayAmount, daily)})`}
        </span>
      </span>
      <span className="nutrient-left">{dayWords(nutrient, dayAmount)}</span>
    </li>
  )
}

/**
 * Every nutrient for the plate and for the day if the student eats it, folded away under
 * one tap so the plate card stays short.
 */
export function PlateNutrients({
  dayBefore,
  plate,
  plateMore,
  mealWord,
}: {
  dayBefore: DayBefore
  plate: Nutrients
  /** The plate's vitamins, minerals, and the rest, with estimates and gaps marked. */
  plateMore: MoreInfo
  mealWord: string
}) {
  const day = addNutrients(dayBefore.eaten, plate)
  const dayMore = addMore([dayBefore.eatenMore, plateMore])
  const notListed = MORE_LIST.filter((nutrient) => plateMore.more?.[nutrient.key] === undefined)
  return (
    <details className="how-calculated day-after">
      <summary>Every nutrient, and your day after this {mealWord}</summary>
      <p className="hint">
        What this plate adds (+), then your day with it: everything logged today at other meals and
        snacks, plus this plate.
      </p>
      <ul className="day-after-list">
        {nutrientRows(dayBefore.targets).map((row) => (
          <MainRow key={row.key} row={row} plate={plate[row.key]} day={day[row.key]} />
        ))}
        {MORE_LIST.map((nutrient) => (
          <MoreRow key={nutrient.key} nutrient={nutrient} plate={plateMore} day={dayMore} />
        ))}
      </ul>
      {(plateMore.moreEstimated ?? []).length > 0 && (
        <p className="hint">
          ≈ estimated from similar USDA foods, because dining hall labels don't list it.
        </p>
      )}
      {hasAtLeast(plateMore) && (
        <p className="hint">≥ at least this much: some dishes on the plate don't list it.</p>
      )}
      {notListed.length > MOST_NAMED_MISSING ? (
        <p className="hint">Most vitamins and minerals aren't listed for these dishes.</p>
      ) : (
        notListed.length > 0 && (
          <p className="hint">
            Not listed for this plate:{' '}
            {notListed.map((nutrient) => nutrient.label.toLowerCase()).join(', ')}.
          </p>
        )
      )}
    </details>
  )
}
