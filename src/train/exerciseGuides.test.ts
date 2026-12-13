import { describe, expect, it } from 'vitest'
import { ARM_HALF, jointsAt, LEG_HALF, type Point } from './demoFigure.ts'
import { EXERCISE_DEMOS } from './exerciseDemos.ts'
import { EXERCISE_GUIDES } from './exerciseGuides.ts'
import { CORE_EXERCISES } from './exercises.ts'

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const FLOOR = 150

describe('exercise guides', () => {
  it('has steps, a mistake to avoid, and a demo for exactly the plans’ own exercises', () => {
    const ids = CORE_EXERCISES.map((exercise) => exercise.id).sort()
    expect(Object.keys(EXERCISE_GUIDES).sort()).toEqual(ids)
    expect(Object.keys(EXERCISE_DEMOS).sort()).toEqual(ids)
    for (const guide of Object.values(EXERCISE_GUIDES)) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3)
      expect(guide.avoid).not.toBe('')
    }
  })

  it.each(Object.entries(EXERCISE_DEMOS))(
    '%s keeps its limbs the same length and its feet above the floor',
    (_id, demo) => {
      for (const amount of [0, 0.25, 0.5, 0.75, 1]) {
        const joints = jointsAt(demo, amount)
        expect(distance(joints.hip, joints.knee)).toBeCloseTo(LEG_HALF, 3)
        expect(distance(joints.knee, joints.ankle)).toBeCloseTo(LEG_HALF, 3)
        // Arms only look shorter where a demo says they point at the viewer.
        if (demo.start.armShown === undefined) {
          expect(distance(joints.shoulder, joints.elbow)).toBeCloseTo(ARM_HALF, 3)
          expect(distance(joints.elbow, joints.hand)).toBeCloseTo(ARM_HALF, 3)
        }
        expect(Math.max(joints.ankle[1], joints.toe[1])).toBeLessThanOrEqual(FLOOR + 2)
      }
    },
  )
})
