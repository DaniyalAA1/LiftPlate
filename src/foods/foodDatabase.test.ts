/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { NewFood } from '../tracker/foodLog.ts'
import { chipotleFood, chipotleMeal } from './chipotle.ts'
import { fillFromSimilar, readDatabase, searchDatabase } from './foodDatabase.ts'

const read = (name: string) => JSON.parse(readFileSync(`src/foods/data/${name}.json`, 'utf8'))
const database = readDatabase({
  usda: read('usdaFoods'),
  restaurants: read('restaurantFoods'),
})
const first = (text: string) => searchDatabase(database, text, 1)[0]?.name

const typed = (name: string, calories: number): NewFood => ({
  date: '2026-12-13',
  name,
  calories,
  proteinGrams: null,
  carbGrams: null,
  fatGrams: null,
})

describe('searching the food database', () => {
  it.each([
    ['banana', 'Banana, raw'],
    ['2 eggs', 'Egg, whole, raw'],
    ['coke', 'Soft drink, cola'],
    ['diet coke', 'Soft drink, cola, diet'],
    ['black coffee', 'Coffee, brewed'],
    ['big mac', 'Big Mac (McDonalds)'],
    ['panda express orange chicken', 'Panda Express Orange Chicken'],
    ['greek yogurt', 'Yogurt, Greek'],
    ['peanut butter', 'Peanut butter'],
  ])('finds “%s” first as %s', (text, name) => expect(first(text)).toBe(name))

  it('finds nothing rather than something unrelated', () => {
    expect(searchDatabase(database, 'xyzzy', 5)).toEqual([])
    expect(searchDatabase(database, '  ', 5)).toEqual([])
  })
})

describe('filling in what a label leaves out', () => {
  it('sizes a similar food to the calories, and keeps what the student typed', () => {
    const { food, similarTo } = fillFromSimilar(
      { ...typed('Cheeseburger', 600), proteinGrams: 40 },
      database,
    )
    expect(similarTo).toMatch(/cheeseburger/i)
    expect(food.proteinGrams).toBe(40)
    expect(food.sodiumMilligrams).toBeGreaterThan(400)
    expect(food.more?.ironMilligrams).toBeGreaterThan(1)
    expect(food.moreEstimated).toContain('ironMilligrams')
    expect(food.estimated).toBe(true)
  })

  it('leaves numbers unknown when nothing is close, instead of making them up', () => {
    const mystery = typed('Zorblax surprise', 300)
    expect(fillFromSimilar(mystery, database)).toEqual({ food: mystery, similarTo: null })
  })

  it('does not use a food whose calories come from somewhere else', () => {
    // An almost pure protein "cookie" is nothing like a real one.
    const protein = { ...typed('Cookie', 100), proteinGrams: 24, carbGrams: 1, fatGrams: 0 }
    expect(fillFromSimilar(protein, database).similarTo).toBeNull()
  })
})

describe('Chipotle meals', () => {
  const total = (text: string) => chipotleFood(chipotleMeal(text))!.amounts

  it('adds up a burrito from Chipotle’s own numbers', () => {
    // 320 tortilla, 180 chicken, 210 rice, 130 beans, 25 salsa, 110 cheese.
    expect(total('chipotle chicken burrito')).toMatchObject({
      calories: 975,
      proteinGrams: 58,
      sodiumMilligrams: 2210,
      cholesterolMilligrams: 155,
    })
    // The sheet lists chips with guacamole as 770.
    expect(total('chipotle chips and guac').calories).toBe(770)
  })

  it('understands what was added, swapped, and left out', () => {
    const { name, build } = chipotleMeal('Chipotle steak bowl brown rice no beans guac sour cream')
    expect(name).toBe('Chipotle steak bowl')
    expect(build).toEqual({
      steak: 1,
      brownRice: 1,
      tomatoSalsa: 1,
      cheese: 1,
      guacamole: 1,
      sourCream: 1,
    })
    expect(chipotleMeal('chipotle double chicken bowl no rice').build).toMatchObject({ chicken: 2 })
    expect(chipotleMeal('chipotle double chicken bowl no rice').build.whiteRice).toBeUndefined()
  })
})
