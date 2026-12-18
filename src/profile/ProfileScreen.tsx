import { WORKOUT_CALORIE_STYLES } from '../tracker/workouts.ts'
import { Buddy } from '../fun/Buddy.tsx'
import { useState, type FormEvent, type ReactNode } from 'react'
import {
  EMPTY_FORM,
  changeUnits,
  describeOwnMaintenance,
  describeWeeklyChange,
  GOAL_TEXT_MAX_LENGTH,
  profileToForm,
  proteinRangeFor,
  readProfileForm,
  usesPace,
  withBodyGoal,
  type ProfileFormErrors,
  type ProfileFormField,
  type ProfileFormValues,
} from './profileForm.ts'
import { RED_MEAT_LIMITS } from '../plan/redMeat.ts'
import {
  MAX_TREATS_PER_WEEK,
  TREAT_MODES,
  TREAT_SIZES,
  WEEKDAYS,
  type TreatMode,
  type TreatSize,
  type Weekday,
} from '../plan/treats.ts'
import {
  SNACK_FEELINGS,
  SNACK_FREQUENCIES,
  SNACK_KINDS,
  type SnackFeeling,
  type SnackFrequency,
  type SnackKind,
} from '../tracker/snacks.ts'
import { ADJUSTMENT_STYLES } from '../tracker/mealAdjustment.ts'
import { BackupSection } from './BackupSection.tsx'
import type { Backup } from './profileBackup.ts'
import { NeverSuggestSection } from './NeverSuggestSection.tsx'
import {
  ACTIVITY_LEVELS,
  BODY_GOALS,
  ENJOYMENT_BALANCES,
  FIBER_PRIORITIES,
  HEALTH_CONDITIONS,
  MAINTENANCE_SOURCES,
  MEAL_NAMES,
  TRAINING_FOCUSES,
  type HealthCondition,
  type MealName,
  type Profile,
} from './profileTypes.ts'
import { AVOIDABLE_TAGS, DIETS, type AvoidableTag, type DietId } from './restrictions.ts'
import {
  LOVABLE_KINDS,
  SKIPPABLE_KINDS,
  type LovableKind,
  type SkippableKind,
} from '../likes/foodKinds.ts'
import { FAT_PERCENT_RANGE } from './targets.ts'
import { TargetsCard } from './TargetsCard.tsx'

type SaveStatus = 'idle' | 'saved' | 'failed'

/** How much to lose or gain a week, with what it means in calories and any safety notes. */
function WeeklyChangeField({
  values,
  errors,
  update,
}: {
  values: ProfileFormValues
  errors: ProfileFormErrors
  update: (field: 'weeklyChange', value: string) => void
}) {
  const meaning = describeWeeklyChange(values)
  const imperial = values.units === 'imperial'
  const gaining = values.bodyGoal === 'buildMuscle' || values.bodyGoal === 'gainWeight'
  const label = `${imperial ? 'Pounds' : 'Kilograms'} to ${gaining ? 'gain' : 'lose'} a week`
  const usualRange = gaining
    ? `Any amount. ${imperial ? '0.5 lb' : '0.25 kg'} a week is the usual advice for building muscle.`
    : `Any amount. ${imperial ? '1 to 2 lb' : '0.5 to 0.9 kg'} a week is the usual safe range.`
  return (
    <Field label={label} hint={usualRange} error={errors.weeklyChange}>
      <input
        type="number"
        inputMode="decimal"
        step={imperial ? 0.25 : 0.05}
        min={0}
        aria-label={label}
        value={values.weeklyChange}
        onChange={(event) => update('weeklyChange', event.target.value)}
      />
      {meaning && !errors.weeklyChange && (
        <span className="field-hint" role="status">
          About {meaning.dailyCalories.toLocaleString('en-US')} calories a day{' '}
          {meaning.direction === 'gain' ? 'above' : 'below'} maintenance.
        </span>
      )}
      {meaning?.warnings.map((warning) => (
        <p key={warning} className="notice">
          {warning}
        </p>
      ))}
    </Field>
  )
}

/** The student's own protein and fat, each inside its range; carbs fill what is left. */
function MacroFields({
  values,
  errors,
  update,
}: {
  values: ProfileFormValues
  errors: ProfileFormErrors
  update: (field: 'ownProteinGrams' | 'ownFatPercent', value: string) => void
}) {
  const range = proteinRangeFor(values)
  return (
    <>
      <Field
        label="Protein a day in grams (optional)"
        hint={
          range === null
            ? 'Leave this empty to use the amount research suggests for you.'
            : `Research supports ${range.low} to ${range.high} g for you. Leave this empty for the app's pick.`
        }
        error={errors.ownProteinGrams}
      >
        <input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label="Protein a day"
          value={values.ownProteinGrams}
          onChange={(event) => update('ownProteinGrams', event.target.value)}
        />
      </Field>
      <Field
        label="Percent of calories from fat (optional)"
        hint={`${FAT_PERCENT_RANGE.low} to ${FAT_PERCENT_RANGE.high}%. Leave this empty for 25%. Less fat leaves more room for carbs, which fill the rest.`}
        error={errors.ownFatPercent}
      >
        <input
          type="number"
          inputMode="numeric"
          min={FAT_PERCENT_RANGE.low}
          max={FAT_PERCENT_RANGE.high}
          aria-label="Percent of calories from fat"
          value={values.ownFatPercent}
          onChange={(event) => update('ownFatPercent', event.target.value)}
        />
      </Field>
    </>
  )
}

/** The student's own maintenance calories, with the formula's estimate beside it. */
function OwnMaintenanceField({
  values,
  errors,
  update,
}: {
  values: ProfileFormValues
  errors: ProfileFormErrors
  update: <Name extends 'ownMaintenance' | 'ownMaintenanceSource'>(
    field: Name,
    value: ProfileFormValues[Name],
  ) => void
}) {
  const meaning = describeOwnMaintenance(values)
  const hasOwn = values.ownMaintenance.trim() !== ''
  return (
    <Field
      label="Your maintenance calories (optional)"
      hint="If you know how many calories a day keep your weight steady, from weeks of tracking your weight or from a watch, type it here and it replaces the formula's estimate. Leave it empty to use the formula."
      error={errors.ownMaintenance}
    >
      <label className="unit-input">
        <input
          type="number"
          inputMode="numeric"
          step={10}
          min={0}
          aria-label="Your maintenance calories"
          value={values.ownMaintenance}
          onChange={(event) => update('ownMaintenance', event.target.value)}
        />
        calories a day
      </label>
      {meaning && (
        <span className="field-hint" role="status">
          The formula's estimate for you is {meaning.formulaCalories.toLocaleString('en-US')}.
        </span>
      )}
      {hasOwn && (
        <select
          aria-label="Where your maintenance number comes from"
          value={values.ownMaintenanceSource}
          onChange={(event) =>
            update(
              'ownMaintenanceSource',
              event.target.value as ProfileFormValues['ownMaintenanceSource'],
            )
          }
        >
          {MAINTENANCE_SOURCES.map((option) => (
            <option key={option.value} value={option.value}>
              From: {option.label}
            </option>
          ))}
        </select>
      )}
      {meaning?.notice && !errors.ownMaintenance && <p className="notice">{meaning.notice}</p>}
    </Field>
  )
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {hint && <span className="field-hint">{hint}</span>}
      {children}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/** Adds the value to the list if it is missing, or removes it if it is there. */
function toggled<Value>(list: Value[], value: Value): Value[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <label className="choice">
      <input type="checkbox" checked={checked} onChange={onChange} />
      {label}
    </label>
  )
}

type ProfileScreenProps = {
  savedProfile: Profile | null
  signedIn: boolean
  /** Saves the profile on the device. Returns false if the browser refused. */
  onSave: (profile: Profile) => boolean
  /** The hall the student usually eats at, kept in the backup code. */
  usualHallId: string | null
  /** Saves what a backup code restores and refills the form with it. */
  onRestore: (backup: Backup) => boolean
  /** True when this screen was rebuilt by a restore, so it can confirm the restore. */
  justRestored: boolean
}

export function ProfileScreen({
  savedProfile,
  signedIn,
  onSave,
  usualHallId,
  onRestore,
  justRestored,
}: ProfileScreenProps) {
  const [values, setValues] = useState<ProfileFormValues>(() =>
    savedProfile ? profileToForm(savedProfile) : EMPTY_FORM,
  )
  const [errors, setErrors] = useState<ProfileFormErrors>({})
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [showRestored, setShowRestored] = useState(justRestored)

  function update<Field extends ProfileFormField>(field: Field, value: ProfileFormValues[Field]) {
    setValues((previous) =>
      field === 'bodyGoal'
        ? withBodyGoal(previous, value as ProfileFormValues['bodyGoal'])
        : { ...previous, [field]: value },
    )
    setErrors((previous) => ({ ...previous, [field]: undefined }))
    setSaveStatus('idle')
    setShowRestored(false)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const result = readProfileForm(values)
    if ('errors' in result) {
      setErrors(result.errors)
      setSaveStatus('idle')
      return
    }
    setErrors({})
    setShowRestored(false)
    setSaveStatus(onSave(result.profile) ? 'saved' : 'failed')
    // The targets appear at the top, above the form the student just finished.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const imperial = values.units === 'imperial'

  return (
    <>
      {showRestored && (
        <p className="save-confirmation" role="status">
          Profile restored from your backup code.
        </p>
      )}
      {savedProfile && <TargetsCard profile={savedProfile} />}

      <form className="profile-form" onSubmit={handleSubmit} noValidate>
        <h2>{savedProfile ? 'Edit your profile' : 'Set up your profile'}</h2>
        <p className="hint">
          {signedIn
            ? 'Saved to your account, and used to work out your daily targets.'
            : 'Saved only on this device, and used to work out your daily targets.'}
        </p>

        <fieldset>
          <legend>About you</legend>
          <Buddy kind="broccoli" side="left" />
          <Field label="Units">
            <div className="choice-row">
              {(['imperial', 'metric'] as const).map((units) => (
                <label key={units} className="choice">
                  <input
                    type="radio"
                    name="units"
                    checked={values.units === units}
                    onChange={() => {
                      setValues((previous) => changeUnits(previous, units))
                      setErrors({})
                      setSaveStatus('idle')
                    }}
                  />
                  {units === 'imperial' ? 'lb, ft/in' : 'kg, cm'}
                </label>
              ))}
            </div>
          </Field>

          <Field label="Age" error={errors.age}>
            <input
              type="number"
              inputMode="numeric"
              aria-label="Age"
              value={values.age}
              onChange={(event) => update('age', event.target.value)}
            />
          </Field>

          <Field
            label="Sex"
            hint="Used to pick the version of the calorie equation."
            error={errors.sex}
          >
            <div className="choice-row">
              {(['male', 'female'] as const).map((sex) => (
                <label key={sex} className="choice">
                  <input
                    type="radio"
                    name="sex"
                    checked={values.sex === sex}
                    onChange={() => update('sex', sex)}
                  />
                  {sex === 'male' ? 'Male' : 'Female'}
                </label>
              ))}
            </div>
          </Field>

          {imperial ? (
            <Field label="Height" error={errors.heightFeet}>
              <div className="choice-row">
                <label className="unit-input">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Height, feet"
                    value={values.heightFeet}
                    onChange={(event) => update('heightFeet', event.target.value)}
                  />
                  ft
                </label>
                <label className="unit-input">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="Height, inches"
                    value={values.heightInches}
                    onChange={(event) => update('heightInches', event.target.value)}
                  />
                  in
                </label>
              </div>
            </Field>
          ) : (
            <Field label="Height" error={errors.heightCm}>
              <label className="unit-input">
                <input
                  type="number"
                  inputMode="decimal"
                  aria-label="Height, centimeters"
                  value={values.heightCm}
                  onChange={(event) => update('heightCm', event.target.value)}
                />
                cm
              </label>
            </Field>
          )}

          <Field label="Weight" error={errors.weight}>
            <label className="unit-input">
              <input
                type="number"
                inputMode="decimal"
                aria-label={imperial ? 'Weight, pounds' : 'Weight, kilograms'}
                value={values.weight}
                onChange={(event) => update('weight', event.target.value)}
              />
              {imperial ? 'lb' : 'kg'}
            </label>
          </Field>

          <Field
            label="Estimated body fat % (optional)"
            hint="From a gym scan or your best guess. Leave it empty and the app will estimate it."
            error={errors.bodyFatPercent}
          >
            <label className="unit-input">
              <input
                type="number"
                inputMode="decimal"
                aria-label="Body fat percent"
                value={values.bodyFatPercent}
                onChange={(event) => update('bodyFatPercent', event.target.value)}
              />
              %
            </label>
          </Field>

          <Field
            label="Which meals do you usually eat?"
            hint="Your daily targets are split evenly across these."
            error={errors.mealsEaten}
          >
            <div className="choice-row" role="group" aria-label="Meals you eat">
              {MEAL_NAMES.map((meal) => (
                <Checkbox
                  key={meal}
                  label={meal}
                  checked={values.mealsEaten.includes(meal)}
                  onChange={() => update('mealsEaten', toggled<MealName>(values.mealsEaten, meal))}
                />
              ))}
            </div>
          </Field>

          <Field
            label="Which meals do you usually take to go?"
            hint="These start on To go on the Menu, with plates that fit the to-go box. You can switch any meal there."
          >
            <div className="choice-row" role="group" aria-label="Meals you take to go">
              {MEAL_NAMES.map((meal) => (
                <Checkbox
                  key={meal}
                  label={meal}
                  checked={values.toGoMeals.includes(meal)}
                  onChange={() => update('toGoMeals', toggled<MealName>(values.toGoMeals, meal))}
                />
              ))}
            </div>
          </Field>

          <Field label="How active are you?" error={errors.activityLevel}>
            <select
              aria-label="Activity level"
              value={values.activityLevel}
              onChange={(event) =>
                update('activityLevel', event.target.value as ProfileFormValues['activityLevel'])
              }
            >
              <option value="">Choose one</option>
              {ACTIVITY_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </select>
          </Field>
          <OwnMaintenanceField values={values} errors={errors} update={update} />
          <Field
            label="When I log a workout in the Today tab"
            hint="Your activity level above already counts a usual week of exercise, and calorie estimates for workouts run high, so eating back half avoids counting it twice. If you log every workout, choose “Mostly sitting” above and eat back all of it."
          >
            <select
              aria-label="Workout calories"
              value={values.workoutCalories}
              onChange={(event) =>
                update(
                  'workoutCalories',
                  event.target.value as ProfileFormValues['workoutCalories'],
                )
              }
            >
              {WORKOUT_CALORIE_STYLES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </fieldset>

        <fieldset>
          <legend>Your goal</legend>
          <Field label="Body goal" error={errors.bodyGoal}>
            <select
              aria-label="Body goal"
              value={values.bodyGoal}
              onChange={(event) =>
                update('bodyGoal', event.target.value as ProfileFormValues['bodyGoal'])
              }
            >
              <option value="">Choose one</option>
              {BODY_GOALS.map((goal) => (
                <option key={goal.value} value={goal.value}>
                  {goal.label}
                </option>
              ))}
            </select>
          </Field>

          {usesPace(values.bodyGoal) && (
            <WeeklyChangeField values={values} errors={errors} update={update} />
          )}

          <Field
            label={`Goal weight in ${imperial ? 'pounds' : 'kilograms'} (optional)`}
            hint="Your targets card then shows about how long it takes at your pace."
            error={errors.goalWeight}
          >
            <input
              type="number"
              inputMode="decimal"
              min={0}
              aria-label="Goal weight"
              value={values.goalWeight}
              onChange={(event) => update('goalWeight', event.target.value)}
            />
          </Field>

          <MacroFields values={values} errors={errors} update={update} />

          <Field label="What do you train for?" error={errors.trainingFocus}>
            <select
              aria-label="Training focus"
              value={values.trainingFocus}
              onChange={(event) =>
                update('trainingFocus', event.target.value as ProfileFormValues['trainingFocus'])
              }
            >
              <option value="">Choose one</option>
              {TRAINING_FOCUSES.map((focus) => (
                <option key={focus.value} value={focus.value}>
                  {focus.label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Event date (optional)"
            hint="A race, tournament, or meet you are preparing for."
            error={errors.eventDate}
          >
            <input
              type="date"
              aria-label="Event date"
              value={values.eventDate}
              onChange={(event) => update('eventDate', event.target.value)}
            />
          </Field>

          <Field
            label="Your long-term goal, in your own words (optional)"
            error={errors.goalInOwnWords}
          >
            <textarea
              aria-label="Long-term goal"
              rows={3}
              maxLength={GOAL_TEXT_MAX_LENGTH}
              placeholder="For example: lose body fat and build muscle while eating well and sleeping well."
              value={values.goalInOwnWords}
              onChange={(event) => update('goalInOwnWords', event.target.value)}
            />
          </Field>
        </fieldset>

        <fieldset>
          <legend>Suggestions</legend>
          <Field
            label="What should your plate favor?"
            hint="Your ratings after meals teach the app what you like. Choose how much that counts against nutrition."
          >
            <select
              aria-label="Nutrition or enjoyment"
              value={values.enjoymentBalance}
              onChange={(event) =>
                update(
                  'enjoymentBalance',
                  event.target.value as ProfileFormValues['enjoymentBalance'],
                )
              }
            >
              {ENJOYMENT_BALANCES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Foods you love"
            hint="Dishes of these kinds count as liked until you rate them, so they win plates that fit your nutrition about as well. Your own ratings always come first."
          >
            <div className="choice-grid">
              {LOVABLE_KINDS.map((kind) => (
                <Checkbox
                  key={kind.id}
                  label={kind.label}
                  checked={values.foodKinds.loved.includes(kind.id)}
                  onChange={() =>
                    update('foodKinds', {
                      ...values.foodKinds,
                      loved: toggled<LovableKind>(values.foodKinds.loved, kind.id),
                    })
                  }
                />
              ))}
            </div>
          </Field>
          <Field
            label="Never suggest these kinds"
            hint="Left out of every suggested plate, the Whole day, and the Week plan. To leave out one dish, tap Not for me under it on a plate."
          >
            <div className="choice-grid">
              {SKIPPABLE_KINDS.map((kind) => (
                <Checkbox
                  key={kind.id}
                  label={kind.label}
                  checked={values.foodKinds.skipped.includes(kind.id)}
                  onChange={() =>
                    update('foodKinds', {
                      ...values.foodKinds,
                      skipped: toggled<SkippableKind>(values.foodKinds.skipped, kind.id),
                    })
                  }
                />
              ))}
            </div>
          </Field>
          <Field
            label="Fiber"
            hint="Fiber keeps you full on a cut and helps digestion. Your goal is at least 38 g (men) or 25 g (women) a day either way. High favors beans, vegetables, and whole grains more when picking your plate, after protein."
          >
            <select
              aria-label="Fiber"
              value={values.fiberPriority}
              onChange={(event) =>
                update('fiberPriority', event.target.value as ProfileFormValues['fiberPriority'])
              }
            >
              {FIBER_PRIORITIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Red meat"
            hint="The World Cancer Research Fund suggests up to 3 portions a week (about 6 oz cooked each) and little or no processed meat, like bacon or sausage."
          >
            <select
              aria-label="Red meat"
              value={values.redMeatLimit}
              onChange={(event) =>
                update('redMeatLimit', event.target.value as ProfileFormValues['redMeatLimit'])
              }
            >
              {RED_MEAT_LIMITS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Sweet treats"
            hint="Plan a dessert, like soft serve or a cookie, inside your calories. “Whenever I want” adds one only to the meals you choose, with “Add a sweet treat” on the Menu; the schedules put it with the last meal you eat that day, and any one can be skipped."
            error={errors.sweetTreats}
          >
            <select
              aria-label="Sweet treats"
              value={values.sweetTreats.mode}
              onChange={(event) =>
                update('sweetTreats', {
                  ...values.sweetTreats,
                  mode: event.target.value as TreatMode,
                })
              }
            >
              {TREAT_MODES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          {values.sweetTreats.mode === 'days' && (
            <Field label="Treat days">
              <div className="choice-row">
                {WEEKDAYS.map((day) => (
                  <Checkbox
                    key={day}
                    label={day}
                    checked={values.sweetTreats.days.includes(day)}
                    onChange={() =>
                      update('sweetTreats', {
                        ...values.sweetTreats,
                        days: toggled<Weekday>(values.sweetTreats.days, day),
                      })
                    }
                  />
                ))}
              </div>
            </Field>
          )}
          {values.sweetTreats.mode === 'perWeek' && (
            <Field
              label="Treats a week"
              hint="Counted from meals you log with a treat, using I'm eating this."
            >
              <select
                aria-label="Treats a week"
                value={values.sweetTreats.perWeek}
                onChange={(event) =>
                  update('sweetTreats', {
                    ...values.sweetTreats,
                    perWeek: Number(event.target.value),
                  })
                }
              >
                {Array.from({ length: MAX_TREATS_PER_WEEK }, (_, index) => index + 1).map(
                  (count) => (
                    <option key={count} value={count}>
                      {count === 1 ? '1 time a week' : `${count} times a week`}
                    </option>
                  ),
                )}
              </select>
            </Field>
          )}
          {values.sweetTreats.mode !== 'off' && (
            <Field label="Treat size">
              <select
                aria-label="Treat size"
                value={values.sweetTreats.size}
                onChange={(event) =>
                  update('sweetTreats', {
                    ...values.sweetTreats,
                    size: event.target.value as TreatSize,
                  })
                }
              >
                {TREAT_SIZES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field
            label="How often do you snack?"
            hint="Between meals, in a usual week. No need to count calories: the app estimates them."
          >
            <select
              aria-label="How often do you snack?"
              value={values.snacking.frequency}
              onChange={(event) =>
                update('snacking', {
                  ...values.snacking,
                  frequency: event.target.value as SnackFrequency,
                })
              }
            >
              {SNACK_FREQUENCIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="What do you usually snack on?"
            hint="Pick any. These become one-tap buttons in the Today tab."
          >
            <div className="choice-row" role="group" aria-label="Usual snacks">
              {SNACK_KINDS.map((kind) => (
                <Checkbox
                  key={kind.value}
                  label={kind.label}
                  checked={values.snacking.usual.includes(kind.value)}
                  onChange={() =>
                    update('snacking', {
                      ...values.snacking,
                      usual: toggled<SnackKind>(values.snacking.usual, kind.value),
                    })
                  }
                />
              ))}
            </div>
          </Field>
          <Field
            label="How do you feel about your snacking?"
            hint="The app plans meals around your routine instead of asking you to change it."
          >
            <select
              aria-label="How do you feel about your snacking?"
              value={values.snacking.feeling}
              onChange={(event) =>
                update('snacking', {
                  ...values.snacking,
                  feeling: event.target.value as SnackFeeling,
                })
              }
            >
              {SNACK_FEELINGS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="When I eat more or less than planned"
            hint="Snacks and meals you log in the Today tab count. Choose how much your next plates change to make up for them."
          >
            <select
              aria-label="When I eat more or less than planned"
              value={values.adjustAfterEating}
              onChange={(event) =>
                update(
                  'adjustAfterEating',
                  event.target.value as ProfileFormValues['adjustAfterEating'],
                )
              }
            >
              {ADJUSTMENT_STYLES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </fieldset>

        <fieldset>
          <legend>Food restrictions</legend>
          <p className="hint">
            Dishes that break these are marked on the menu and never suggested.
          </p>
          <Field label="Diet">
            <div className="choice-grid">
              {DIETS.map((diet) => (
                <Checkbox
                  key={diet.value}
                  label={diet.label}
                  checked={values.restrictions.diets.includes(diet.value)}
                  onChange={() =>
                    update('restrictions', {
                      ...values.restrictions,
                      diets: toggled<DietId>(values.restrictions.diets, diet.value),
                    })
                  }
                />
              ))}
            </div>
          </Field>
          <Field label="Conditions and intolerances">
            <Checkbox
              label="Celiac disease (no gluten at all)"
              checked={values.restrictions.celiac}
              onChange={() =>
                update('restrictions', {
                  ...values.restrictions,
                  celiac: !values.restrictions.celiac,
                })
              }
            />
            <Checkbox
              label="Lactose intolerant"
              checked={values.restrictions.lactoseIntolerant}
              onChange={() =>
                update('restrictions', {
                  ...values.restrictions,
                  lactoseIntolerant: !values.restrictions.lactoseIntolerant,
                })
              }
            />
          </Field>
          <Field label="Allergies and things to avoid">
            <div className="choice-grid">
              {AVOIDABLE_TAGS.map((tag) => (
                <Checkbox
                  key={tag}
                  label={tag}
                  checked={values.restrictions.avoid.includes(tag)}
                  onChange={() =>
                    update('restrictions', {
                      ...values.restrictions,
                      avoid: toggled<AvoidableTag>(values.restrictions.avoid, tag),
                    })
                  }
                />
              ))}
            </div>
          </Field>
        </fieldset>

        <fieldset>
          <legend>Health conditions (optional)</legend>
          <p className="hint">
            This app is not a medical tool. These make your targets more careful (for example, no
            calorie deficit) and suggest seeing a registered dietitian.
          </p>
          <div className="choice-grid">
            {HEALTH_CONDITIONS.map((condition) => (
              <Checkbox
                key={condition.value}
                label={condition.label}
                checked={values.conditions.includes(condition.value)}
                onChange={() =>
                  update('conditions', toggled<HealthCondition>(values.conditions, condition.value))
                }
              />
            ))}
          </div>
        </fieldset>

        <button type="submit" className="primary-button">
          {savedProfile ? 'Save changes' : 'Save and see my targets'}
        </button>
        {Object.values(errors).some(Boolean) && (
          <p className="field-error" role="alert">
            Some answers need fixing. Look for the red notes above.
          </p>
        )}
        {saveStatus === 'saved' && (
          <p className="save-confirmation" role="status">
            {signedIn ? 'Saved to your account.' : 'Saved on this device.'} Your updated targets are
            at the top.
          </p>
        )}
        {saveStatus === 'failed' && (
          <p className="notice" role="alert">
            Your targets are shown above, but this browser would not save them. Private browsing can
            block saving; try a regular window.
          </p>
        )}
      </form>

      <NeverSuggestSection />

      <BackupSection
        savedProfile={savedProfile}
        usualHallId={usualHallId}
        signedIn={signedIn}
        onRestore={onRestore}
      />
    </>
  )
}
