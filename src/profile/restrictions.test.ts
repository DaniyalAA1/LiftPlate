import { describe, expect, it } from 'vitest'
import { describeRestrictions, NO_RESTRICTIONS, restrictionProblems } from './restrictions.ts'

// Tags copied from real ISR items on 2026-10-19.
const halalChickenSalad = ['Eggs', 'Soy', 'Sulfites', 'Halal']
const chocolateChipPancakesJain = ['Corn', 'Gluten', 'Milk', 'Soy', 'Wheat', 'Jain', 'Vegetarian']
const whiteRice = ['Jain', 'Vegan', 'Vegetarian']
const pancakeSyrup = ['Corn', 'Vegan', 'Vegetarian']
const beefChili = ['Corn']
const porkBelly = ['Pork']
const vodkaSauce = ['Alcohol', 'Milk', 'Vegetarian']

describe('restrictionProblems', () => {
  it('finds nothing wrong when there are no restrictions', () => {
    expect(restrictionProblems(halalChickenSalad, NO_RESTRICTIONS)).toEqual([])
  })

  it('marks dishes containing an avoided allergen', () => {
    const noEggs = { ...NO_RESTRICTIONS, avoid: ['Eggs' as const] }
    expect(restrictionProblems(halalChickenSalad, noEggs)).toEqual(['contains eggs'])
    expect(restrictionProblems(whiteRice, noEggs)).toEqual([])
  })

  it('never shows gluten or wheat to someone with celiac disease', () => {
    const celiac = { ...NO_RESTRICTIONS, celiac: true }
    expect(restrictionProblems(chocolateChipPancakesJain, celiac)).toEqual([
      'contains gluten',
      'contains wheat',
    ])
    expect(restrictionProblems(whiteRice, celiac)).toEqual([])
  })

  it('only allows dishes marked Jain for a Jain diet', () => {
    const jain = { ...NO_RESTRICTIONS, diets: ['jain' as const] }
    expect(restrictionProblems(whiteRice, jain)).toEqual([])
    // Vegan, but not checked for onion, garlic, and root vegetables.
    expect(restrictionProblems(pancakeSyrup, jain)).toEqual(['not marked Jain'])
  })

  it('allows halal-tagged meat and meat-free dishes, but not other meat or alcohol', () => {
    const halal = { ...NO_RESTRICTIONS, diets: ['halal' as const] }
    expect(restrictionProblems(halalChickenSalad, halal)).toEqual([])
    expect(restrictionProblems(whiteRice, halal)).toEqual([])
    expect(restrictionProblems(beefChili, halal)).toEqual(['not marked halal'])
    expect(restrictionProblems(vodkaSauce, halal)).toEqual(['contains alcohol'])
  })

  it('treats vegan dishes as vegetarian', () => {
    const vegetarian = { ...NO_RESTRICTIONS, diets: ['vegetarian' as const] }
    expect(restrictionProblems(pancakeSyrup, vegetarian)).toEqual([])
    expect(restrictionProblems(beefChili, vegetarian)).toEqual(['not marked vegetarian'])
  })

  it('keeps pork and gelatin away from someone who avoids pork', () => {
    const noPork = { ...NO_RESTRICTIONS, diets: ['noPork' as const] }
    expect(restrictionProblems(porkBelly, noPork)).toEqual(['contains pork'])
    expect(restrictionProblems(['Gelatin', 'Red Dye'], noPork)).toEqual(['contains gelatin'])
  })
})

describe('lactose intolerance', () => {
  it('marks dairy dishes as containing lactose rather than naming an allergy', () => {
    const lactose = { ...NO_RESTRICTIONS, lactoseIntolerant: true }
    expect(restrictionProblems(chocolateChipPancakesJain, lactose)).toEqual([
      'contains dairy (lactose)',
    ])
    expect(restrictionProblems(whiteRice, lactose)).toEqual([])
  })
})

describe('describeRestrictions', () => {
  it('summarizes diets, allergies, and celiac in plain words', () => {
    expect(
      describeRestrictions({
        diets: ['halal'],
        avoid: ['Eggs', 'MSG'],
        celiac: true,
        lactoseIntolerant: true,
      }),
    ).toBe('Halal, no eggs, no MSG, celiac (no gluten), lactose intolerant')
  })
})
