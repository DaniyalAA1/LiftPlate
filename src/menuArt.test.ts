import { describe, expect, it } from 'vitest'
import { dishPicture, stationColor } from './menuArt.ts'

describe('dishPicture', () => {
  it.each([
    ['Chop Chae', 'Entrees', '🍜'],
    ['Chaeyuk Stir Fry', 'Entrees', '🥘'],
    ['Greek Chicken Breast', 'Proteins', '🍗'],
    ['Halal Beef Burger', 'Entrees', '🍔'],
    ['Impossible Burger', 'Entrees', '🍔'],
    ['Pepperoni Thin Crust Pizza', 'Entrees', '🍕'],
    ['Penne Pasta', 'Starches', '🍝'],
    ['White Rice', 'Starches', '🍚'],
    ['Caesar Salad', 'Salads & Salad Bar', '🥗'],
    ['Banana', 'Fruits', '🍌'],
    ['Chicken Gumbo with Andouille Sausage', 'Soups', '🍲'],
    ['Steamed Broccoli Florets', 'Vegetables', '🥦'],
    ['Mediterranean Grilled Tofu', 'Proteins', '🌱'],
    ['Tuna Salad', 'Proteins', '🐟'],
    ['Scrambled Eggs', 'Entrees', '🍳'],
    ['Double Chocolate Chip Cookie', 'Desserts', '🍪'],
  ])('shows %s as %s', (name, category, expected) => {
    expect(dishPicture(name, category).emoji).toBe(expected)
  })

  it('falls back to a picture for the category when the name says nothing', () => {
    expect(dishPicture('Ratatouille', 'Vegetables').emoji).toBe('🥕')
    expect(dishPicture('Good Karma Bowl', 'Other').emoji).toBe('🍽️')
  })

  it('names every picture, so a screen reader can describe it', () => {
    expect(dishPicture('Banana', 'Fruits').label).toBe('Banana')
  })
})

describe('stationColor', () => {
  it('gives known stations their own colors', () => {
    expect(stationColor('Fusion 48')).not.toBe(stationColor('Saporito Pizza'))
    expect(stationColor('Grillworks')).toBe('#e8890c')
  })

  it('always gives the same unknown station the same color', () => {
    expect(stationColor('Sky Garden')).toBe(stationColor('Sky Garden'))
  })
})
