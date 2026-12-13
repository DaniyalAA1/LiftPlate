import { describe, expect, it } from 'vitest'
import { meatKind, redMeatAllowance, weekStart } from './redMeat.ts'

function kind(name: string, traits: string[] = []) {
  return meatKind({ name, traits })
}

describe('meatKind', () => {
  it('finds red meat by name, including dishes from real ISR menus', () => {
    expect(kind('Beef Bulgogi')).toBe('red')
    expect(kind('Mongolian Beef')).toBe('red')
    expect(kind('Halal Beef Burger')).toBe('red')
    expect(kind('Halal Spiced Lamb')).toBe('red')
    expect(kind('Beef Meatballs')).toBe('red')
    // ISR, December 2026: no "beef" in the name.
    expect(kind('Carne Asada with Peppers and Onions')).toBe('red')
    expect(kind('Pork Al Pastor Tacos')).toBe('red')
  })

  it('finds pork by its tag even without a red-meat word', () => {
    expect(kind('Smoked Belly', ['Pork'])).toBe('red')
  })

  it('marks cured meats as processed, whatever the animal', () => {
    expect(kind('Applewood Bacon', ['Pork'])).toBe('processed')
    expect(kind('Chicken Sausage Pizza')).toBe('processed')
    expect(kind('Pepperoni Pizza', ['Pork'])).toBe('processed')
  })

  it('never counts plant-based, vegetarian, or poultry dishes', () => {
    expect(kind('Impossible Burger', ['Vegan', 'Vegetarian'])).toBeNull()
    expect(kind('Plant-Based Chicken Fajitas')).toBeNull()
    expect(kind('Turkey Meatballs')).toBeNull()
    expect(kind('Chicken Mongolian Vegan', ['Vegan'])).toBeNull()
    expect(kind('Herb Grilled Chicken Breast')).toBeNull()
    expect(kind('Kale Chickpea Burgers')).toBeNull()
    expect(kind('Chicken Asada Bowl')).toBeNull()
  })

  it('does not mistake words that merely contain a meat word', () => {
    expect(kind('Hamburger Bun', ['Vegan', 'Vegetarian'])).toBeNull()
    expect(kind('Shamrock Cookie')).toBeNull()
  })
})

describe('redMeatAllowance', () => {
  it('allows red meat under the guideline until three red-meat meals this week', () => {
    expect(redMeatAllowance('guideline', 2)).toMatchObject({
      allowRed: true,
      allowProcessed: false,
    })
    expect(redMeatAllowance('guideline', 3).allowRed).toBe(false)
  })

  it('allows one red-meat meal a week when stricter, and none for no red meat', () => {
    expect(redMeatAllowance('stricter', 0).allowRed).toBe(true)
    expect(redMeatAllowance('stricter', 1).allowRed).toBe(false)
    expect(redMeatAllowance('none', 0).allowRed).toBe(false)
  })

  it('caps red meat at about 6 oz a meal unless there is no limit', () => {
    expect(redMeatAllowance('guideline', 0).maxRedGramsPerMeal).toBe(170)
    expect(redMeatAllowance('noLimit', 9)).toEqual({
      allowProcessed: true,
      allowRed: true,
      maxRedGramsPerMeal: Infinity,
    })
  })
})

describe('weekStart', () => {
  it('finds the Monday of the week', () => {
    expect(weekStart('2026-10-19')).toBe('2026-10-19')
    expect(weekStart('2026-10-25')).toBe('2026-10-19')
    expect(weekStart('2026-10-26')).toBe('2026-10-26')
  })
})
