import { describe, expect, it } from 'vitest'
import { cleanBarcode, readLookup, readSearch } from './barcode.ts'

// Trimmed from Open Food Facts' real answers.
const greekYogurt = {
  status: 1,
  product: {
    product_name: 'Greek Yogurt Strawberry',
    brands: 'Chobani',
    serving_size: '1 container (150 g)',
    serving_quantity: 150,
    nutriments: {
      'energy-kcal_serving': 110,
      proteins_serving: 11,
      carbohydrates_serving: 15,
      fat_serving: 0,
      sugars_serving: 14,
      sodium_serving: 0.06,
      'energy-kcal_100g': 73.3,
    },
  },
}

describe('barcodes', () => {
  it('accepts store barcodes, ignoring spaces and dashes', () => {
    expect(cleanBarcode(' 0894700 010045 ')).toBe('0894700010045')
    expect(cleanBarcode('8-94700-01004')).toBe('89470001004')
    expect(cleanBarcode('1234')).toBeNull()
    expect(cleanBarcode('abc12345678')).toBeNull()
  })

  it('reads a product with per-serving numbers, adding the brand to the name', () => {
    const result = readLookup('0894700010045', greekYogurt)
    expect(result.status).toBe('found')
    if (result.status !== 'found') return
    expect(result.food.name).toBe('Chobani Greek Yogurt Strawberry')
    expect(result.food.servingLabel).toBe('1 container (150 g)')
    expect(result.food.perServing).toEqual({
      calories: 110,
      proteinGrams: 11,
      carbGrams: 15,
      fatGrams: 0,
      fiberGrams: null,
      sugarGrams: 14,
      saturatedFatGrams: null,
      sodiumMilligrams: 60,
    })
  })

  it('reads search matches by name, with the brand cleaned up, skipping ones without calories', () => {
    const foods = readSearch({
      hits: [
        {
          code: '0202715008528',
          brands: ['xx:Chobani'],
          product_name: 'Zero Sugar Vanilla',
          serving_size: '170.0g',
          serving_quantity: 170,
          nutriments: { 'energy-kcal_100g': 41.2, proteins_100g: 7.65, sodium_100g: 0.041 },
        },
        { code: '1', product_name: 'Mystery', nutriments: {} },
      ],
    })
    expect(foods).toHaveLength(1)
    expect(foods[0].name).toBe('Chobani Zero Sugar Vanilla')
    expect(foods[0].perServing?.calories).toBeCloseTo(70, 0)
    expect(foods[0].perServing?.sodiumMilligrams).toBeCloseTo(69.7, 0)
    expect(readSearch({ error: 'down' })).toEqual([])
  })

  it('works out a serving from per-100 g numbers and the serving weight', () => {
    const result = readLookup('1', {
      status: 1,
      product: {
        product_name: 'Trail Mix',
        serving_quantity: 30,
        nutriments: { 'energy-kcal_100g': 500, proteins_100g: 15 },
      },
    })
    if (result.status !== 'found') throw new Error('expected a food')
    expect(result.food.perServing?.calories).toBe(150)
    expect(result.food.perServing?.proteinGrams).toBe(4.5)
    expect(result.food.perServing?.fatGrams).toBeNull()
  })

  it('leaves out a label no food could have', () => {
    // Real: a Fairlife shake entered with 23,000 calories per 100 g (2026-12-13).
    const shake = {
      product_name: 'Core power chocolate',
      serving_quantity: 414,
      nutriments: { 'energy-kcal_100g': 23000, proteins_100g: 26 },
    }
    expect(readSearch({ hits: [shake] })).toEqual([])
    expect(readLookup('1', { status: 1, product: shake }).status).toBe('notFound')
    // Olive oil really is this dense.
    const oil = {
      product_name: 'Olive oil',
      nutriments: { 'energy-kcal_100g': 884, fat_100g: 100 },
    }
    expect(readSearch({ hits: [oil] })).toHaveLength(1)
  })

  it('does not repeat a brand already in the name', () => {
    const result = readLookup('3017620422003', {
      status: 1,
      product: {
        product_name: 'Nutella',
        brands: 'Nutella, Ferrero',
        nutriments: { 'energy-kcal_100g': 539 },
      },
    })
    if (result.status !== 'found') throw new Error('expected a food')
    expect(result.food.name).toBe('Nutella')
    expect(result.food.perServing).toBeNull()
    expect(result.food.per100Grams?.calories).toBe(539)
  })

  it('treats an unknown barcode, or one with no calories, as not found', () => {
    expect(readLookup('1', { status: 0, status_verbose: 'product not found' }).status).toBe(
      'notFound',
    )
    expect(
      readLookup('1', { status: 1, product: { product_name: 'Water', nutriments: {} } }).status,
    ).toBe('notFound')
    expect(readLookup('1', 'not json').status).toBe('notFound')
  })

  it('reads the rest of the label, turning grams into milligrams and micrograms', () => {
    const result = readLookup('1', {
      status: 1,
      product: {
        product_name: 'Milk',
        nutriments: {
          'energy-kcal_serving': 80,
          calcium_serving: 0.38,
          'vitamin-d_serving': 0.000005,
          cholesterol_serving: 0.005,
        },
      },
    })
    if (result.status !== 'found') throw new Error('expected a food')
    const more = result.food.perServing?.more
    expect(more?.calciumMilligrams).toBeCloseTo(380)
    expect(more?.vitaminDMicrograms).toBeCloseTo(5)
    expect(more?.cholesterolMilligrams).toBeCloseTo(5)
    expect(more?.ironMilligrams).toBeUndefined()
  })
})
