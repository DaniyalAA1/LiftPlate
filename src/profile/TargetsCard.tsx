import { calculateTargets, type Targets } from './targets.ts'
import type { Profile } from './profileTypes.ts'
import { calorieEquation, calorieSteps, calorieSummary } from './calorieSteps.ts'
import { goalGuidelines, limitGuidelines, rangePosition, type GoalGuideline } from './guidelines.ts'
import { goalWeightSummary } from './goalWeight.ts'
import { useCampusDate } from '../useCampusDate.ts'
import { Buddy } from '../fun/Buddy.tsx'

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

function proteinExplanation(targets: Targets): string {
  const rule = targets.proteinRule
  const range = `${rule.rangeGramsPerKg.low}–${rule.rangeGramsPerKg.high}`
  if (targets.proteinIsOwn) {
    const weight = rule.basis === 'leanMass' ? 'lean mass' : 'body weight'
    return `Protein: ${targets.proteinGrams} g, your own choice, held inside the ${range} g per kg of ${weight} that research supports for your goal and training.`
  }
  if (rule.basis === 'leanMass') {
    const source = targets.bodyFatIsEstimated
      ? 'estimated from your height, weight, age, and sex (add your own estimate in your profile for a closer number)'
      : 'your own estimate'
    return `Protein: ${rule.gramsPerKg} g per kg of lean mass. Your lean mass is about ${targets.leanMassKg} kg, at ${targets.bodyFatPercent}% body fat, ${source}. Research on lifting while cutting supports ${range} g per kg of lean mass; fat tissue does not add to protein needs.`
  }
  return `Protein: ${rule.gramsPerKg} g per kg of body weight, within the ${range} g per kg that research supports for your goal and training.`
}

const WORKOUT_NOTE: Record<Profile['workoutCalories'], string> = {
  half: 'On days you log a workout, the Today tab adds half its calories on top.',
  all: 'On days you log a workout, the Today tab adds all its calories on top.',
  trackOnly: 'Workouts you log are tracked but do not change this target.',
}

/** The calorie target as steps, each with its number and where it comes from. */
function CalorieMath({ profile, targets }: { profile: Profile; targets: Targets }) {
  const steps = calorieSteps(profile, targets)
  return (
    <section className="calorie-math" aria-labelledby="calorie-math-heading">
      <h3 id="calorie-math-heading" className="limits-heading">
        Your {formatNumber(targets.calories)} calories
      </h3>
      <p className="calorie-summary">{calorieSummary(profile, targets)}</p>
      <ol className="calorie-steps">
        {steps.map((step) => (
          <li key={step.label}>
            <span className="step-label">
              {step.label}
              {step.change && <span className="step-change"> {step.change}</span>}
            </span>
            <span className="step-total">{formatNumber(step.total)}</span>
          </li>
        ))}
      </ol>
      <p className="calorie-equation">
        {calorieEquation(targets)}{' '}
        <span className="hint">calories a day, rounded to the nearest 10</span>
      </p>
      <p className="hint">{WORKOUT_NOTE[profile.workoutCalories]}</p>
    </section>
  )
}

const POSITION_TEXT = {
  below: 'Below the range',
  within: 'In range',
  above: 'Above the range',
} as const

/** A bar showing the recommended range as a band, with a dot for the student's number. */
function RangeBar({ guideline }: { guideline: GoalGuideline }) {
  const range = guideline.range
  if (range === null) return null
  const high = range.high ?? Math.max(guideline.value, range.low) * 1.3
  const margin = Math.max((high - range.low) * 0.5, high * 0.1)
  const scaleLow = Math.max(0, range.low - margin)
  const scaleHigh = high + margin
  const percent = (value: number) =>
    Math.min(100, Math.max(0, ((value - scaleLow) / (scaleHigh - scaleLow)) * 100))
  const bandEnd = range.high === null ? 100 : percent(range.high)
  return (
    <div className="range-bar" aria-hidden="true">
      <span
        className="range-band"
        style={{ left: `${percent(range.low)}%`, width: `${bandEnd - percent(range.low)}%` }}
      />
      <span
        className={`range-dot range-dot-${rangePosition(guideline)}`}
        style={{ left: `${percent(guideline.value)}%` }}
      />
    </div>
  )
}

/** How long the goal weight takes at this pace, and where an event date falls. */
function GoalWeight({ profile, targets }: { profile: Profile; targets: Targets }) {
  const today = useCampusDate()
  const lines = goalWeightSummary(profile, targets, today)
  if (lines.length === 0) return null
  return (
    <section aria-labelledby="goal-weight-heading">
      <h3 id="goal-weight-heading" className="limits-heading">
        Getting to your goal
      </h3>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="hint">
        An estimate from 7,700 calories a kilogram. Real weight loss usually slows as you get
        lighter, so update your weight in your profile every week or two.
      </p>
    </section>
  )
}

/** The daily targets worked out from a profile, with how each was calculated. */
export function TargetsCard({ profile }: { profile: Profile }) {
  const targets = calculateTargets(profile)
  const goals = goalGuidelines(profile, targets)
  const limits = limitGuidelines(profile, targets)

  return (
    <section className="targets-card" aria-labelledby="targets-heading">
      <Buddy kind="broccoli" />
      <h2 id="targets-heading">Your daily targets</h2>
      <ul className="guidelines">
        {goals.map((goal) => {
          const position = rangePosition(goal)
          return (
            <li key={goal.label} className="guideline">
              <div className="guideline-head">
                <span className="guideline-label">{goal.label}</span>
                <span className="guideline-value">
                  {formatNumber(goal.value)}
                  {goal.unit}
                </span>
              </div>
              <RangeBar guideline={goal} />
              <p className="guideline-range">
                {goal.range === null ? 'Guideline' : 'Range'}: {goal.rangeText}
                {position && (
                  <span className={`guideline-position position-${position}`}>
                    {' '}
                    · {POSITION_TEXT[position]}
                  </span>
                )}
              </p>
              <p className="guideline-source">{goal.source}</p>
            </li>
          )
        })}
      </ul>
      <h3 className="limits-heading">Daily limits: stay under</h3>
      <ul className="guidelines">
        {limits.map((limit) => (
          <li key={limit.label} className="guideline">
            <div className="guideline-head">
              <span className="guideline-label">{limit.label}</span>
              <span className="guideline-value">{limit.limitText}</span>
            </div>
            <p className="guideline-range">{limit.guidance}</p>
            <p className="guideline-source">{limit.source}</p>
          </li>
        ))}
      </ul>
      {targets.notes.map((note) => (
        <p key={note} className="notice">
          {note}
        </p>
      ))}
      <GoalWeight profile={profile} targets={targets} />
      <CalorieMath profile={profile} targets={targets} />
      <details className="how-calculated">
        <summary>How these were calculated</summary>
        <ul>
          {calorieSteps(profile, targets).map((step) => (
            <li key={step.label}>
              {step.label}: {step.source}
            </li>
          ))}
          <li>
            The Mifflin-St Jeor equation is the one the Academy of Nutrition and Dietetics
            recommends.
          </li>
          <li>{proteinExplanation(targets)}</li>
          <li>
            Fat: {targets.fatPercent}% of calories
            {profile.ownFatPercent ? ', your own choice inside' : ', the middle of'} the Dietary
            Guidelines' 20–35% range. Carbs: the calories left after protein and fat, to fuel
            training.
          </li>
          <li>
            Fiber: at least the adequate intake of 38 g for men or 25 g for women, the goal the
            American Heart Association also uses, or 14 g per 1,000 calories if that is more.
          </li>
          <li>
            Sodium: aim for under 2,000 mg, the World Health Organization's goal, and stay under
            2,300 mg, the Dietary Guidelines' limit (1,500 mg for both with high blood pressure, the
            American Heart Association's ideal). Suggested plates aim for each meal's share.
          </li>
          <li>
            Added sugar: at most 36 g for men or 25 g for women. Saturated fat: about 6% of
            calories. Both are the American Heart Association's limits.
          </li>
        </ul>
        <p className="hint">
          These are estimates for healthy adults, not medical advice. Your body's response over a
          few weeks is the best guide.
        </p>
      </details>
    </section>
  )
}
