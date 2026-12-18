// On each suggested plate, the plates later (or earlier) today that it was planned with, and
// what the whole day adds up to with them, so the student sees that the meals fit together.

import type { Profile } from '../profile/profileTypes.ts'
import { addNutrients, nutrientsOfTotals } from '../tracker/nutrients.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { snackToClose } from '../tracker/snacks.ts'
import type { DayPartner } from './dayPairing.ts'
import type { DayBefore } from './PlateNutrients.tsx'
import { plateMore, totalsOf, type Plate } from './plateBuilder.ts'

const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

type Amount = {
  label: string
  amount: number
  target: number
  unit: string
  /** A goal to reach, a target to land near (within 10%), or a limit to stay under. */
  kind: 'goal' | 'near' | 'limit'
}

// Calories, carbs, and fat this near their targets are on target, as in the week's scorecard.
const NEAR_SHARE = 0.1

function AmountText({ label, amount, target, unit, kind }: Amount) {
  const gap = formatNumber(Math.abs(target - amount))
  const gapUnit = unit === '' ? ' cal' : unit
  const over = Math.round(amount) > Math.round(target)
  const note =
    kind === 'limit'
      ? over && ' (over)'
      : kind === 'goal'
        ? Math.round(amount) < Math.round(target) && ` (${gap}${gapUnit} short)`
        : Math.abs(amount - target) > target * NEAR_SHARE &&
          ` (${gap}${gapUnit} ${over ? 'over' : 'short'})`
  return (
    <span className={kind === 'limit' && over ? 'nutrient-over' : undefined}>
      {label} {formatNumber(amount)}
      {unit} of {formatNumber(target)}
      {unit}
      {note}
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
  profile,
}: {
  plate: Plate
  partners: DayPartner[]
  dayBefore: DayBefore
  /** Calories eaten today so far, and set aside for snacks still to come. */
  caloriesBefore: number
  /** For a snack to suggest when the plates can't reach the day's protein or calories. */
  profile: Pick<Profile, 'snacking' | 'conditions'>
}) {
  const savedFoods = useFoodLog().saved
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
    { label: 'Calories', amount: calories, target: targets.calories, unit: '', kind: 'near' },
    {
      label: 'protein',
      amount: nutrients.proteinGrams,
      target: targets.proteinGrams,
      unit: ' g',
      kind: 'goal',
    },
    {
      label: 'carbs',
      amount: nutrients.carbGrams,
      target: targets.carbGrams,
      unit: ' g',
      kind: 'near',
    },
    {
      label: 'fat',
      amount: nutrients.fatGrams,
      target: targets.fatGrams,
      unit: ' g',
      kind: 'near',
    },
    {
      label: 'fiber',
      amount: nutrients.fiberGrams,
      target: targets.fiberGrams,
      unit: ' g',
      kind: 'goal',
    },
  ]
  const limits: Amount[] = [
    {
      label: 'added sugar',
      amount: nutrients.sugarGrams,
      target: targets.addedSugarLimitGrams,
      unit: ' g',
      kind: 'limit',
    },
    {
      label: 'sat. fat',
      amount: nutrients.saturatedFatGrams,
      target: targets.saturatedFatLimitGrams,
      unit: ' g',
      kind: 'limit',
    },
    ...(cholesterol > 0
      ? [
          {
            label: 'cholesterol',
            amount: cholesterol,
            target: 300,
            unit: ' mg',
            kind: 'limit' as const,
          },
        ]
      : []),
  ]
  const snack = snackToClose(
    profile,
    {
      proteinGrams: targets.proteinGrams - nutrients.proteinGrams,
      calories: targets.calories - calories,
    },
    targets.calories,
    savedFoods,
  )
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
      {snack && (
        <p className="snack-suggestion" role="note">
          {snack.text} Snacks are extra: the meals are planned to cover the day on their own.
        </p>
      )}
      <p className="hint">
        Chosen together: under each limit when the menu allows it, then as close to your goals as it
        can get. Cholesterol is kept low too, but never at the cost of protein. Sugar counts what is
        added: fruit, vegetables, and plain yogurt and milk do not count.
      </p>
    </div>
  )
}
