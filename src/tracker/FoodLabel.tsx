import type { NewFood } from './foodLog.ts'
import {
  formatMore,
  hasAtLeast,
  hedgedMore,
  MORE_LIST,
  type MoreInfo,
  type MoreNutrient,
} from './moreNutrients.ts'
import { formatAmount, NUTRIENT_KEYS, type Nutrients } from './nutrients.ts'

// More nutrients than this not listed are summed up in words rather than named one by one.
const MOST_NAMED_MISSING = 8

const CORE_LABELS: Record<(typeof NUTRIENT_KEYS)[number], string> = {
  proteinGrams: 'Protein',
  carbGrams: 'Carbs',
  fatGrams: 'Fat',
  fiberGrams: 'Fiber',
  sugarGrams: 'Sugar',
  saturatedFatGrams: 'Saturated fat',
  sodiumMilligrams: 'Sodium',
}

function MoreRow({ nutrient, info }: { nutrient: MoreNutrient; info: MoreInfo }) {
  const amount = info.more?.[nutrient.key]
  if (amount === undefined) return null
  const { daily } = nutrient
  const over = nutrient.kind === 'limit' && daily !== undefined && amount > daily
  return (
    <li className={over ? 'nutrient-over' : undefined}>
      <span>
        <strong>{nutrient.label}</strong> {hedgedMore(info, nutrient.key, amount)}
      </span>
      {daily !== undefined && (
        <span className="nutrient-left">
          {Math.round((amount / daily) * 100)}% of {formatMore(nutrient.key, daily)}
          {nutrient.kind === 'limit' && ' limit'}
        </span>
      )}
    </li>
  )
}

/** Vitamins, minerals, and the rest of the label, against the FDA's daily amounts. */
export function MoreNutrientList({ info }: { info: MoreInfo }) {
  const unknown = MORE_LIST.filter((nutrient) => info.more?.[nutrient.key] === undefined)
  return (
    <>
      <ul className="day-after-list">
        {MORE_LIST.map((nutrient) => (
          <MoreRow key={nutrient.key} nutrient={nutrient} info={info} />
        ))}
      </ul>
      {(info.moreEstimated ?? []).length > 0 && (
        <p className="hint">≈ estimated from a similar food, because a label doesn’t list it.</p>
      )}
      {hasAtLeast(info) && (
        <p className="hint">≥ at least this much: something counted doesn’t list it.</p>
      )}
      {unknown.length > MOST_NAMED_MISSING ? (
        <p className="hint">Most vitamins and minerals aren’t listed here.</p>
      ) : (
        unknown.length > 0 && (
          <p className="hint">
            Not listed: {unknown.map((nutrient) => nutrient.label.toLowerCase()).join(', ')}.
          </p>
        )
      )}
    </>
  )
}

/** One food's or meal's whole label, folded away under its name. */
export function FullLabel({
  core,
  info,
  name,
}: {
  core: Partial<Record<keyof Nutrients, number | null>>
  info: MoreInfo
  name: string
}) {
  return (
    <details className="full-label">
      <summary aria-label={`All nutrition for ${name}`}>All nutrition</summary>
      <ul className="day-after-list">
        {NUTRIENT_KEYS.map((key) => {
          const amount = core[key]
          return (
            <li key={key}>
              <span>
                <strong>{CORE_LABELS[key]}</strong>{' '}
                {amount === null || amount === undefined ? 'unknown' : formatAmount(key, amount)}
              </span>
            </li>
          )
        })}
      </ul>
      <MoreNutrientList info={info} />
    </details>
  )
}

export function FoodLabel({ food }: { food: NewFood }) {
  return <FullLabel core={food} info={food} name={food.name} />
}
