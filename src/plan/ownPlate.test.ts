import { describe, expect, it } from 'vitest'
import type { NewFood } from '../tracker/foodLog.ts'
import type { Meal, MenuItem } from '../menuTypes.ts'
import {
  addPick,
  changeServings,
  loggedDishes,
  menuDishes,
  ownPlateNutrition,
  picksFromLogged,
  searchDishes,
} from './ownPlate.ts'

function dish(id: number, name: string, calories: number | null, protein = 10): MenuItem {
  return {
    id,
    name,
    category: 'Entrees',
    servingSize: 'Slice',
    traits: [],
    nutrition: {
      calories,
      proteinGrams: protein,
      fiberGrams: 2,
      sugarGrams: 1,
      sodiumMilligrams: 300,
      totalFatGrams: 8,
      saturatedFatGrams: 3,
      carbGrams: 30,
    },
  }
}

const lunch: Meal = {
  name: 'Lunch',
  stations: [
    {
      name: 'Saporito',
      items: [dish(1, 'Pepperoni Pizza', 300, 12), dish(2, 'Cheese Pizza', 280, 11)],
    },
    {
      name: 'Grillworks',
      items: [dish(3, 'Grilled Chicken Breast', 130, 21), dish(4, 'Mystery', null)],
    },
  ],
}
const bars = [
  { name: 'Salad Bar', items: [dish(5, 'Spinach', 10, 1), dish(1, 'Pepperoni Pizza', 300)] },
]

describe('own plate', () => {
  it('lists every dish with calories once, including the self-serve bars', () => {
    const names = menuDishes(lunch, bars).map((d) => d.item.name)
    expect(names).toEqual(['Pepperoni Pizza', 'Cheese Pizza', 'Grilled Chicken Breast', 'Spinach'])
  })

  it('finds dishes by any part of the name or station, best matches first', () => {
    const dishes = menuDishes(lunch, bars)
    expect(searchDishes(dishes, 'pizza').map((d) => d.item.name)).toEqual([
      'Pepperoni Pizza',
      'Cheese Pizza',
    ])
    expect(searchDishes(dishes, 'CHEESE sapor').map((d) => d.item.name)).toEqual(['Cheese Pizza'])
    // A dish found only by its station's name comes after dishes named for the search.
    const withSalad = [
      { item: dish(9, 'Caesar Salad', 120), stationName: 'Saporito Pizza' },
      ...dishes,
    ]
    expect(searchDishes(withSalad, 'pizza').map((d) => d.item.name)).toEqual([
      'Pepperoni Pizza',
      'Cheese Pizza',
      'Caesar Salad',
    ])
    expect(searchDishes(dishes, 'chicken')[0].stationName).toBe('Grillworks')
    expect(searchDishes(dishes, '   ')).toEqual([])
  })

  it('adds servings, steps by half, and drops a dish at zero', () => {
    const [pizza, , chicken] = menuDishes(lunch, bars)
    let picks = addPick([], pizza)
    picks = addPick(picks, pizza)
    picks = addPick(picks, chicken)
    expect(picks.map((p) => p.servings)).toEqual([2, 1])
    picks = changeServings(picks, chicken.item.id, -0.5)
    expect(picks[1].servings).toBe(0.5)
    picks = changeServings(picks, chicken.item.id, -0.5)
    expect(picks).toHaveLength(1)
    // Two slices of pepperoni pizza.
    expect(ownPlateNutrition(picks).calories).toBe(600)
    expect(ownPlateNutrition(picks).nutrients.proteinGrams).toBe(24)
  })

  it('logs plain dish names, so ratings teach the app about that dish', () => {
    const [pizza] = menuDishes(lunch, bars)
    const picks = changeServings(addPick([], pizza), pizza.item.id, 1)
    expect(loggedDishes(picks)).toEqual([
      { name: 'Pepperoni Pizza', stationName: 'Saporito', meat: 'processed', servings: 2 },
    ])
  })

  it('notes red meat in a meal typed in from outside the hall, for the weekly count', () => {
    const steak = { name: 'Chipotle steak bowl', calories: 800, proteinGrams: 45 } as NewFood
    const tofu = { name: 'Chipotle sofritas bowl', calories: 700, proteinGrams: 25 } as NewFood
    expect(loggedDishes([], [steak, tofu]).map((dish) => dish.meat)).toEqual(['red', null])
  })
})

describe('picksFromLogged', () => {
  const dishes = [
    { item: dish(1, 'Grilled Chicken', 200), stationName: 'Grillworks' },
    { item: dish(2, 'Lettuce', 5), stationName: 'Salad Bar' },
  ]

  it('brings back logged servings, one serving for older logs, and names missing dishes', () => {
    const { picks, missing } = picksFromLogged(dishes, [
      { name: 'Grilled Chicken', stationName: 'Grillworks', servings: 1.5 },
      { name: 'Lettuce', stationName: 'Salad Bar' },
      { name: 'Chipotle bowl', stationName: 'Not from the menu' },
    ])
    expect(picks.map((pick) => [pick.item.name, pick.servings])).toEqual([
      ['Grilled Chicken', 1.5],
      ['Lettuce', 1],
    ])
    expect(missing).toEqual(['Chipotle bowl'])
  })
})
