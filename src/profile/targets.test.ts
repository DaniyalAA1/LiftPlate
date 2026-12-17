import { describe, expect, it } from 'vitest'
import type { Profile } from './profileTypes.ts'
import { NO_RESTRICTIONS } from './restrictions.ts'
import {
  calculateTargets,
  deurenbergBodyFatPercent,
  mifflinStJeor,
  proteinRule,
} from './targets.ts'
import { NO_TREATS } from '../plan/treats.ts'
import { NO_FOOD_KINDS } from '../likes/foodKinds.ts'

const lifterCutting: Profile = {
  units: 'metric',
  age: 20,
  sex: 'male',
  heightCm: 180,
  weightKg: 80,
  bodyFatPercent: null,
  activityLevel: 'moderate',
  ownMaintenance: null,
  bodyGoal: 'loseFat',
  paceKgPerWeek: 0.5,
  trainingFocus: 'strength',
  eventDate: null,
  goalInOwnWords: '',
  restrictions: NO_RESTRICTIONS,
  conditions: [],
  mealsEaten: ['Lunch', 'Dinner'],
  toGoMeals: [],
  enjoymentBalance: 'balanced',
  redMeatLimit: 'guideline',
  sweetTreats: NO_TREATS,
  adjustAfterEating: 'partway',
  fiberPriority: 'standard',
  foodKinds: NO_FOOD_KINDS,
  workoutCalories: 'half',
  snacking: { frequency: 'rarely', usual: [], feeling: 'works' },
}

describe('mifflinStJeor', () => {
  it('matches the published equation for men', () => {
    // 10 × 80 + 6.25 × 180 − 5 × 20 + 5
    expect(mifflinStJeor(lifterCutting)).toBe(1830)
  })

  it('matches the published equation for women', () => {
    // 10 × 60 + 6.25 × 165 − 5 × 25 − 161
    const profile: Profile = {
      ...lifterCutting,
      sex: 'female',
      age: 25,
      heightCm: 165,
      weightKg: 60,
    }
    expect(mifflinStJeor(profile)).toBe(1345.25)
  })
})

describe('calculateTargets', () => {
  it('works out every target for a lifter losing fat', () => {
    expect(calculateTargets(lifterCutting)).toEqual({
      restingCalories: 1830,
      // 1,830 × 1.55 for moderate exercise
      activityMultiplier: 1.55,
      maintenanceCalories: 2840,
      maintenanceIsOwn: false,
      formulaMaintenanceCalories: 2840,
      goalCalorieChange: -550,
      raisedToCalorieFloor: false,
      // 0.5 kg a week is a 550-calorie daily deficit
      calories: 2290,
      // 2.5 g per kg of lean mass: 80 kg at an estimated 18% body fat is 65.6 kg lean
      proteinGrams: 164,
      proteinRangeGrams: { low: 151, high: 203 },
      proteinIsOwn: false,
      fatPercent: 25,
      proteinRule: { gramsPerKg: 2.5, rangeGramsPerKg: { low: 2.3, high: 3.1 }, basis: 'leanMass' },
      bodyFatPercent: 18,
      bodyFatIsEstimated: true,
      leanMassKg: 65.6,
      // 2,290 calories give 32 g by the 14 g per 1,000 rule; a man's goal never drops below 38 g
      fiberGrams: 38,
      fiberMinimumGrams: 30,
      // 25% of 2,290 calories is 572 calories of fat, at 9 per gram
      fatGrams: 64,
      // The rest: 2,290 − 164 × 4 (protein) − 64 × 9 (fat) = 1,058 calories, at 4 per gram
      carbGrams: 265,
      sodiumGoalMilligrams: 2000,
      sodiumLimitMilligrams: 2300,
      // American Heart Association: 36 g for men (10% of calories would allow 57 g).
      addedSugarLimitGrams: 36,
      // 6% of 2,290 calories, at 9 calories a gram.
      saturatedFatLimitGrams: 15,
      notes: [],
    })
  })

  it('warns when protein and fat leave carbs under the daily minimum', () => {
    // A lean, sedentary lifter on the 1,200-calorie floor: 117 g protein and 33 g fat
    // leave (1,200 − 468 − 297) / 4 = 109 g of carbs.
    const targets = calculateTargets({
      ...lifterCutting,
      sex: 'female',
      heightCm: 155,
      weightKg: 55,
      bodyFatPercent: 15,
      activityLevel: 'sedentary',
    })
    expect(targets.carbGrams).toBe(109)
    expect(targets.notes.some((note) => note.includes('130 g daily minimum'))).toBe(true)
  })

  it('limits added sugar to the American Heart Association amount for women', () => {
    const targets = calculateTargets({ ...lifterCutting, sex: 'female' })
    expect(targets.addedSugarLimitGrams).toBe(25)
    // Saturated fat follows calories: 6% of them, at 9 calories a gram.
    expect(targets.saturatedFatLimitGrams).toBe(Math.round((targets.calories * 0.06) / 9))
  })

  it("uses the student's own body fat estimate for lean mass when given", () => {
    const targets = calculateTargets({ ...lifterCutting, bodyFatPercent: 25 })
    // 80 kg at 25% body fat is 60 kg lean; 60 × 2.5
    expect(targets.leanMassKg).toBe(60)
    expect(targets.proteinGrams).toBe(150)
    expect(targets.bodyFatIsEstimated).toBe(false)
  })

  it('bases protein on body weight when not lifting in a deficit', () => {
    const targets = calculateTargets({ ...lifterCutting, bodyGoal: 'buildMuscle' })
    // 1.6 g per kg of body weight, up to 2.2
    expect(targets.proteinGrams).toBe(128)
    expect(targets.proteinRangeGrams).toEqual({ low: 128, high: 176 })
  })

  it('uses the pace chosen, but warns past 1% of body weight a week', () => {
    const targets = calculateTargets({ ...lifterCutting, weightKg: 60, paceKgPerWeek: 0.75 })
    const maintenance = calculateTargets({ ...lifterCutting, weightKg: 60, bodyGoal: 'maintain' })
    // 0.75 kg a week is an 825-calorie daily deficit; 1% of 60 kg would be 0.6 kg
    expect(maintenance.calories - targets.calories).toBe(830)
    expect(targets.notes[0]).toMatch(/1% of your body weight/)
  })

  it('allows a 2,000-calorie change either way, with a safety warning past 1,000', () => {
    // Very active, so a big deficit stays above the 1,500-calorie floor
    const maintenance = calculateTargets({
      ...lifterCutting,
      activityLevel: 'very',
      bodyGoal: 'maintain',
    })
    // 1.36 kg a week is 3 lb, 1,500 calories a day; 1.82 kg is about 4 lb, 2,000 a day
    const cutting = calculateTargets({
      ...lifterCutting,
      activityLevel: 'very',
      paceKgPerWeek: 1.36,
    })
    expect(maintenance.calories - cutting.calories).toBe(1500)
    expect(cutting.notes.some((note) => note.includes('NIH and CDC'))).toBe(true)
    const gaining = calculateTargets({
      ...lifterCutting,
      activityLevel: 'very',
      bodyGoal: 'gainWeight',
      paceKgPerWeek: 1.82,
    })
    expect(gaining.calories - maintenance.calories).toBe(2000)
    expect(gaining.notes.some((note) => note.includes('most of the extra gain would be fat'))).toBe(
      true,
    )
  })

  it('lets the muscle-building goals choose their pace too', () => {
    const maintenance = calculateTargets({ ...lifterCutting, bodyGoal: 'maintain' })
    // 0.34 kg is 0.75 lb a week
    const building = calculateTargets({
      ...lifterCutting,
      bodyGoal: 'buildMuscle',
      paceKgPerWeek: 0.34,
    })
    expect(building.calories - maintenance.calories).toBe(370)
    expect(building.notes).toEqual([])
  })

  it('keeps 250 calories for muscle goals saved before they asked for a pace', () => {
    const maintenance = calculateTargets({ ...lifterCutting, bodyGoal: 'maintain' })
    const recomp = calculateTargets({ ...lifterCutting, bodyGoal: 'recomp', paceKgPerWeek: 0 })
    expect(maintenance.calories - recomp.calories).toBe(250)
  })

  it('never goes below the usual calorie floor, and says so', () => {
    const targets = calculateTargets({
      ...lifterCutting,
      sex: 'female',
      heightCm: 150,
      weightKg: 45,
      activityLevel: 'sedentary',
    })
    expect(targets.calories).toBe(1200)
    expect(targets.notes.some((note) => note.includes('1200'))).toBe(true)
  })

  it('does not set a deficit for someone under 18', () => {
    const teen = { ...lifterCutting, age: 16 }
    expect(calculateTargets(teen).calories).toBe(calculateTargets(teen).maintenanceCalories)
  })

  it('adds the chosen surplus for building muscle', () => {
    // 0.25 kg a week (about 0.5 lb) is 275 calories a day
    const targets = calculateTargets({
      ...lifterCutting,
      bodyGoal: 'buildMuscle',
      paceKgPerWeek: 0.25,
    })
    expect(targets.calories - targets.maintenanceCalories).toBe(280)
  })
})

describe('deurenbergBodyFatPercent', () => {
  it('matches the published equation', () => {
    // 1.2 × BMI 24.69 + 0.23 × 20 − 10.8 − 5.4
    expect(deurenbergBodyFatPercent(lifterCutting)).toBeCloseTo(18.03, 2)
  })
})

describe('proteinRule', () => {
  it('follows the research for each goal and training focus', () => {
    expect(proteinRule(lifterCutting)).toMatchObject({ gramsPerKg: 2.5, basis: 'leanMass' })
    expect(proteinRule({ ...lifterCutting, bodyGoal: 'maintain' })).toMatchObject({
      gramsPerKg: 1.6,
      basis: 'bodyWeight',
    })
    expect(
      proteinRule({ ...lifterCutting, bodyGoal: 'maintain', trainingFocus: 'endurance' }),
    ).toMatchObject({ gramsPerKg: 1.6, rangeGramsPerKg: { low: 1.4, high: 2.0 } })
  })

  it('gives the Recommended Dietary Allowance to someone who does not exercise', () => {
    expect(
      proteinRule({
        ...lifterCutting,
        bodyGoal: 'maintain',
        trainingFocus: 'generalHealth',
        activityLevel: 'sedentary',
      }).gramsPerKg,
    ).toBe(0.8)
  })
})

describe('health conditions', () => {
  it('lowers the sodium aim and limit to 1,500 mg for high blood pressure', () => {
    const targets = calculateTargets({ ...lifterCutting, conditions: ['highBloodPressure'] })
    expect(targets.sodiumGoalMilligrams).toBe(1500)
    expect(targets.sodiumLimitMilligrams).toBe(1500)
    expect(targets.notes.some((note) => note.includes('American Heart Association'))).toBe(true)
  })

  it('does not set a deficit or raise protein with diabetes, and suggests a dietitian', () => {
    const targets = calculateTargets({ ...lifterCutting, conditions: ['diabetes'] })
    expect(targets.calories).toBe(targets.maintenanceCalories)
    expect(targets.proteinRule.basis).toBe('bodyWeight')
    expect(targets.notes.some((note) => note.includes('registered dietitian'))).toBe(true)
  })

  it('keeps protein at the standard 0.8 g per kg with kidney disease', () => {
    const targets = calculateTargets({ ...lifterCutting, conditions: ['kidneyDisease'] })
    expect(targets.proteinGrams).toBe(64)
  })

  it('never sets a deficit during pregnancy, and keeps protein at least 1.1 g per kg', () => {
    const targets = calculateTargets({
      ...lifterCutting,
      sex: 'female',
      trainingFocus: 'generalHealth',
      activityLevel: 'sedentary',
      conditions: ['pregnantOrBreastfeeding'],
    })
    expect(targets.calories).toBe(targets.maintenanceCalories)
    expect(targets.proteinRule.gramsPerKg).toBe(1.1)
  })
})

describe('fiber goal', () => {
  it('never drops below the adequate intake on a cut, for men and women', () => {
    expect(calculateTargets(lifterCutting).fiberGrams).toBe(38)
    const woman = calculateTargets({ ...lifterCutting, sex: 'female', weightKg: 60 })
    expect(woman.fiberGrams).toBe(25)
    expect(woman.fiberMinimumGrams).toBe(20)
  })

  it('keeps the calorie rule when it is already higher', () => {
    const bulking: Profile = {
      ...lifterCutting,
      bodyGoal: 'buildMuscle',
      activityLevel: 'extra',
      fiberPriority: 'high',
    }
    const targets = calculateTargets(bulking)
    expect(targets.fiberGrams).toBe(Math.round((targets.calories / 1000) * 14))
    expect(targets.fiberGrams).toBeGreaterThan(38)
  })
})

describe('own protein and fat', () => {
  it('uses the choices, with carbs filling what is left', () => {
    const usual = calculateTargets(lifterCutting)
    const own = calculateTargets({
      ...lifterCutting,
      ownProteinGrams: usual.proteinRangeGrams.high,
      ownFatPercent: 20,
    })
    expect(own.proteinGrams).toBe(usual.proteinRangeGrams.high)
    expect(own.fatGrams).toBe(Math.round((own.calories * 0.2) / 9))
    expect(own.proteinGrams * 4 + own.carbGrams * 4 + own.fatGrams * 9).toBeCloseTo(
      own.calories,
      -1,
    )
  })

  it('holds protein inside the range when weight or goal changed since it was chosen', () => {
    const { proteinRangeGrams } = calculateTargets(lifterCutting)
    const chosen = (grams: number) =>
      calculateTargets({ ...lifterCutting, ownProteinGrams: grams }).proteinGrams
    expect(chosen(400)).toBe(proteinRangeGrams.high)
    expect(chosen(20)).toBe(proteinRangeGrams.low)
  })

  it('keeps protein at the kidney disease amount whatever was chosen', () => {
    const targets = calculateTargets({
      ...lifterCutting,
      conditions: ['kidneyDisease'],
      ownProteinGrams: 200,
    })
    expect(targets.proteinGrams).toBe(64)
  })
})
