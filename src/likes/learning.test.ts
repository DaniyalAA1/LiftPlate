import { describe, expect, it } from 'vitest'
import { isUnwanted, learnLikes, predictLike, tasteWords, type DishRating } from './learning.ts'

function rated(dishName: string, rating: number): DishRating {
  return { dishName, rating, date: '2026-10-19' }
}

describe('tasteWords', () => {
  it('keeps the food words and drops sizes, diet labels, and filler', () => {
    expect(tasteWords("Grace's Quinoa Salad (JAIN)")).toEqual(['grace', 'quinoa', 'salad'])
    expect(tasteWords('Halal Beef Brisket')).toEqual(['beef', 'brisket'])
  })
})

describe('predictLike', () => {
  it('starts every dish at a neutral 5', () => {
    expect(predictLike(learnLikes([]), 'Mongolian Beef')).toMatchObject({ score: 5, basis: 'none' })
  })

  it('moves a dish only part of the way on one rating, and further as ratings agree', () => {
    const once = predictLike(learnLikes([rated('Mongolian Beef', 9)]), 'Mongolian Beef')
    const threeTimes = predictLike(
      learnLikes([
        rated('Mongolian Beef', 9),
        rated('Mongolian Beef', 9),
        rated('Mongolian Beef', 9),
      ]),
      'mongolian beef',
    )
    expect(once.score).toBeGreaterThan(5)
    expect(once.score).toBeLessThan(threeTimes.score)
    expect(threeTimes.score).toBeLessThan(9)
  })

  it('predicts a new dish from the words it shares with rated dishes', () => {
    const model = learnLikes([rated('Mongolian Beef', 9), rated('Beef Bulgogi', 8)])
    const chili = predictLike(model, 'Beef Chili')
    expect(chili.basis).toBe('similar')
    expect(chili.detail).toBe('beef')
    expect(chili.score).toBeGreaterThan(6)
    expect(predictLike(model, 'Steamed Tofu').score).toBe(5)
  })

  it('marks a dish rated 0 as hated', () => {
    expect(
      predictLike(learnLikes([rated('Sautéed Mushrooms', 0)]), 'Sautéed Mushrooms').hated,
    ).toBe(true)
  })
})

describe('changing your mind', () => {
  it('brings a hated dish back once it is rated higher later', () => {
    const model = learnLikes([rated('Beef Chili', 0), rated('Beef Chili', 7)])
    expect(predictLike(model, 'Beef Chili').hated).toBe(false)
    expect(isUnwanted(model, 'Beef Chili')).toBe(false)
  })
})

describe('isUnwanted', () => {
  it('hides a hated dish after a single 0', () => {
    expect(isUnwanted(learnLikes([rated('Beef Chili', 0)]), 'Beef Chili')).toBe(true)
  })

  it('stops suggesting a dish only after it has been rated low more than once', () => {
    const once = learnLikes([rated('Fried Kale', 1)])
    expect(isUnwanted(once, 'Fried Kale')).toBe(false)
    const twice = learnLikes([rated('Fried Kale', 1), rated('Fried Kale', 1)])
    expect(isUnwanted(twice, 'Fried Kale')).toBe(true)
  })

  it('keeps suggesting dishes that are rated well', () => {
    const model = learnLikes([rated('Beef Bulgogi', 8), rated('Beef Bulgogi', 9)])
    expect(isUnwanted(model, 'Beef Bulgogi')).toBe(false)
  })
})

describe('the never-suggest list', () => {
  it('leaves out a blocked dish whatever its capitals, without souring similar dishes', () => {
    const model = learnLikes([], ['Vegan Ground Beef'])
    expect(isUnwanted(model, 'vegan ground beef')).toBe(true)
    // "Vegan" is not a taste word, so a word-based dislike would have hit real beef.
    expect(isUnwanted(model, 'Ground Beef')).toBe(false)
    expect(predictLike(model, 'Ground Beef')).toMatchObject({ score: 5, basis: 'none' })
  })
})
