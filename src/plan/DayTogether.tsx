// On each suggested plate, the plates later (or earlier) today that it was planned with, and
// what the whole day adds up to with them, so the student sees that the meals fit together.

import { addNutrients, nutrientsOfTotals } from '../tracker/nutrients.ts'
import type { DayPartner } from './dayPairing.ts'
import type { DayBefore } from './PlateNutrients.tsx'
import { plateMore, totalsOf, type Plate } from './plateBuilder.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

type Amount = { label: string; amount: number; target: number; unit: string; limit: boolean }

function AmountText({ label, amount, target, unit, limit }: Amount) {
  const over = limit && Math.round(amount) > Math.round(target)
  // Goals within 10% count as met, as on the plate's bars.
  const short = !limit && amount < target * 0.9
  return (
    <span className={over ? 'nutrient-over' : undefined}>
      {label} {formatNumber(amount)}
      {unit} of {formatNumber(target)}
      {unit}
      {over && ' (over)'}
      {short && ` (${formatNumber(target - amount)}${unit === '' ? ' cal' : unit} short)`}
    </span>
  )
}

/** Sodium against the aim, and whether the day is still under the firm cap above it. */
function SodiumText({ amount, aim, cap }: { amount: number; aim: number; cap: number }) {
  const rounded = Math.round(amount)
  const words =
    rounded > cap
      ? ` (over the ${formatNumber(cap)} mg cap)`
      : rounded > aim
        ? ` (over the ${formatNumber(aim)} mg aim, under the ${formatNumber(cap)} mg cap)`
        : ` (under the ${formatNumber(aim)} mg aim)`
  return (
    <span className={rounded > cap ? 'nutrient-over' : undefined}>
      Sodium {formatNumber(amount)} mg{words}
    </span>
  )
}

export function DayTogether({
  plate,
  partners,
  dayBefore,
  caloriesBefore,
}: {
  plate: Plate
  partners: DayPartner[]
  dayBefore: DayBefore
  /** Calories eaten today so far, and set aside for snacks still to come. */
  caloriesBefore: number
}) {
  if (partners.length === 0) return null
  const plates = [plate, ...partners.map((partner) => partner.plate)]
  const parts = plates.flatMap((each) => each.parts)
  const nutrients = addNutrients(dayBefore.eaten, nutrientsOfTotals(totalsOf(parts)))
  const calories = caloriesBefore + totalsOf(parts).calories
  const cholesterol =
    (dayBefore.eatenMore.more?.cholesterolMilligrams ?? 0) +
    (plateMore(parts).cholesterolMilligrams ?? 0)
  const { targets } = dayBefore
  const goals: Amount[] = [
    { label: 'Calories', amount: calories, target: targets.calories, unit: '', limit: false },
    {
      label: 'protein',
      amount: nutrients.proteinGrams,
      target: targets.proteinGrams,
      unit: ' g',
      limit: false,
    },
    {
      label: 'fiber',
      amount: nutrients.fiberGrams,
      target: targets.fiberGrams,
      unit: ' g',
      limit: false,
    },
  ]
  const limits: Amount[] = [
    {
      label: 'added sugar',
      amount: nutrients.sugarGrams,
      target: targets.addedSugarLimitGrams,
      unit: ' g',
      limit: true,
    },
    {
      label: 'sat. fat',
      amount: nutrients.saturatedFatGrams,
      target: targets.saturatedFatLimitGrams,
      unit: ' g',
      limit: true,
    },
    ...(cholesterol > 0
      ? [{ label: 'cholesterol', amount: cholesterol, target: 300, unit: ' mg', limit: true }]
      : []),
  ]
  const joined = (amounts: Amount[]) =>
    amounts.map((amount, index) => (
      <span key={amount.label}>
        {index > 0 && ' · '}
        <AmountText {...amount} />
      </span>
    ))
  return (
    <div className="day-together">
      {partners.map((partner) => {
        const main = partner.plate.parts.find((part) => part.role === 'main')
        return (
          <p key={partner.mealName}>
            <strong>Planned with {partner.mealName.toLowerCase()}:</strong>{' '}
            {main?.item.name ?? 'a plate'} ({formatNumber(partner.plate.totals.calories)} cal,{' '}
            {formatNumber(partner.plate.totals.proteinGrams)} g protein)
          </p>
        )
      })}
      <p>
        <strong>Your day with both:</strong> {joined(goals)}
      </p>
      <p>
        <SodiumText
          amount={nutrients.sodiumMilligrams}
          aim={targets.sodiumGoalMilligrams}
          cap={targets.sodiumLimitMilligrams}
        />
        {' · '}
        {joined(limits)}
      </p>
      <p className="hint">
        Chosen together: under each limit when the menu allows it, then as close to your goals as it
        can get. Cholesterol is kept low too, but never at the cost of protein. Sugar counts what is
        added: fruit, vegetables, and plain yogurt and milk do not count.
      </p>
    </div>
  )
}
