import { describe, expect, it } from 'vitest'
import { readStoredProfile } from '../profile/profileStorage.ts'
import { testProfile } from '../tracker/testFixtures.ts'
import { lovedKindsOf, NO_FOOD_KINDS, skippedKindOf, type FoodKindChoices } from './foodKinds.ts'
import { isUnwanted, learnLikes, LOVED_LIKE, predictLike } from './learning.ts'

// Daniyal's own answer (2026-12-15).
const daniyal: FoodKindChoices = {
  loved: ['grilled', 'chicken', 'turkey', 'mediterranean', 'fruit', 'vegetables', 'softServe'],
  skipped: ['plantBasedChicken'],
}

describe('kinds of food, on real ISR dish names', () => {
  it('finds the kinds a dish is', () => {
    expect(lovedKindsOf(daniyal, { name: 'Herb Grilled Chicken Breast' })).toEqual([
      'Grilled food',
      'Chicken',
    ])
    expect(lovedKindsOf(daniyal, { name: 'Ras el Hanout Spiced Lamb' })).toEqual(['Mediterranean'])
    expect(lovedKindsOf(daniyal, { name: 'Fresh Pineapple', category: 'Fruits' })).toEqual([
      'Fruit',
    ])
    // Greek yogurt is a dairy food, not a Mediterranean dish.
    expect(lovedKindsOf(daniyal, { name: 'Plain Greek Yogurt' })).toEqual([])
  })

  it('does not count plant-based chicken as chicken, and skips it', () => {
    const nuggets = { name: 'Plant-Based Chicken Nuggets' }
    expect(lovedKindsOf(daniyal, nuggets)).toEqual([])
    expect(skippedKindOf(daniyal, nuggets)).toBe('Plant-based chicken')
    // Other vegan food is fine (Daniyal).
    expect(skippedKindOf(daniyal, { name: 'Vegan Ground Beef' })).toBeNull()
    expect(skippedKindOf(daniyal, { name: 'Julienned Chicken' })).toBeNull()
  })
})

describe('loved and skipped kinds in the like model', () => {
  it('starts an unrated dish of a loved kind as liked', () => {
    const model = learnLikes([], [], daniyal)
    const prediction = predictLike(model, 'Turkey Burger')
    expect(prediction.score).toBe(LOVED_LIKE)
    expect(prediction.basis).toBe('loved')
    expect(predictLike(learnLikes([]), 'Turkey Burger').score).toBe(5)
  })

  it("puts the student's own rating ahead of a loved kind", () => {
    const model = learnLikes(
      [{ dishName: 'Turkey Burger', rating: 2, date: '2026-12-10' }],
      [],
      daniyal,
    )
    expect(predictLike(model, 'Turkey Burger').score).toBeLessThan(5)
  })

  it('leaves a skipped kind out of suggestions', () => {
    const model = learnLikes([], [], daniyal)
    expect(isUnwanted(model, "Crispy Chick'n Patty")).toBe(true)
    expect(isUnwanted(model, 'Steamed Tofu')).toBe(false)
  })
})

describe('food kinds saved with the profile', () => {
  it('reads a profile saved before the question existed as no kinds, and drops unknown ones', () => {
    const { foodKinds: _left, ...older } = testProfile
    expect(readStoredProfile(JSON.stringify(older))?.foodKinds).toEqual(NO_FOOD_KINDS)
    const saved = { ...testProfile, foodKinds: { loved: ['chicken', 'pizza'], skipped: ['pork'] } }
    expect(readStoredProfile(JSON.stringify(saved))?.foodKinds).toEqual({
      loved: ['chicken'],
      skipped: ['pork'],
    })
  })
})
