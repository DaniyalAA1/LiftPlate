import { describe, expect, it, vi } from 'vitest'
import { ClarkResting, type askModel } from '../clark/askModel.ts'
import { readEstimate } from './foodEstimate.ts'
import { answerEstimate } from './foodEstimateServer.ts'
import { adjustedMealBudget } from './mealAdjustment.ts'

// A real answer from Groq for "fairlife core power chocolate protein shake" (2026-12-09).
const shake =
  '{"name":"Fairlife Core Power Chocolate Shake","amount":"1 bottle (14 fl oz)","calories":210,"proteinGrams":30,"carbGrams":8,"fatGrams":5,"fiberGrams":0,"sugarGrams":7,"saturatedFatGrams":4,"sodiumMilligrams":250,"source":"label","confidence":"high","note":"Based on the label."}'
const keys = { groq: 'groq-key', gemini: 'gemini-key' }

describe('reading the AI estimate', () => {
  it('reads every number, even with words around the JSON', () => {
    const estimate = readEstimate(`Here you go:\n${shake}\nEnjoy!`)
    expect(estimate).toMatchObject({ calories: 210, proteinGrams: 30, sodiumMilligrams: 250 })
    expect(estimate?.source).toBe('label')
  })

  it('refuses a reply with a missing or impossible number, or one that is not food', () => {
    expect(readEstimate(shake.replace('"calories":210', '"calories":-5'))).toBeNull()
    expect(readEstimate(shake.replace('"proteinGrams":30,', ''))).toBeNull()
    expect(readEstimate('{"error": "not food"}')).toBeNull()
    expect(readEstimate('I could not tell')).toBeNull()
  })
})

describe('the estimate server', () => {
  it('asks Groq first and returns the estimate', async () => {
    const ask = vi.fn<typeof askModel>().mockResolvedValue(shake)
    const reply = await answerEstimate({ description: 'fairlife chocolate' }, keys, ask)
    expect(reply.status).toBe(200)
    expect(ask.mock.calls[0][0]).toBe('groq')
  })

  it('falls back to Gemini when Groq is resting', async () => {
    const ask = vi
      .fn<typeof askModel>()
      .mockRejectedValueOnce(new ClarkResting('limit'))
      .mockResolvedValueOnce(shake)
    const reply = await answerEstimate({ description: 'fairlife chocolate' }, keys, ask)
    expect(reply.status === 200 && reply.body.provider).toBe('gemini')
  })

  it('says when the text is not food, and refuses an empty or very long description', async () => {
    const ask = vi.fn<typeof askModel>().mockResolvedValue('{"error": "not food"}')
    expect((await answerEstimate({ description: 'fix my car' }, keys, ask)).status).toBe(422)
    expect((await answerEstimate({ description: '  ' }, keys, ask)).status).toBe(400)
    expect((await answerEstimate({ description: 'x'.repeat(301) }, keys, ask)).status).toBe(400)
  })
})

describe('the note after a small snack', () => {
  it('does not claim the profile keeps meals regular when it adjusts partway', () => {
    const regular = {
      calories: 1200,
      proteinGrams: 90,
      carbGrams: 120,
      fatGrams: 33,
      fiberGrams: 15,
      sodiumGoalMilligrams: 1150,
      sugarLimitGrams: 25,
      saturatedFatLimitGrams: 12,
      more: {},
    }
    const result = adjustedMealBudget({
      regular,
      dailyCalories: 2400,
      mealsEaten: ['Lunch', 'Dinner'],
      mealName: 'Lunch',
      date: '2026-12-09',
      loggedMeals: [],
      foods: [
        {
          id: 'yogurt',
          date: '2026-12-09',
          name: 'Chobani Zero Sugar',
          calories: 60,
          proteinGrams: 11,
          carbGrams: 5,
          fatGrams: 0,
          loggedAt: '2026-12-09T15:00:00Z',
        },
      ],
      style: 'partway',
      snackAllowance: 0,
    })
    expect(result.note).toContain('stays about the same')
    expect(result.note).not.toContain('as set in your profile')
  })
})
