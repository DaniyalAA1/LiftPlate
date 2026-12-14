import { afterEach, describe, expect, it, vi } from 'vitest'
import { answerBrandSearch } from './brandFoodsServer.ts'
import { unpackAmounts } from './foodAmounts.ts'

// Shortened from a real USDA answer (2026-12-13).
const CORE_POWER = {
  fdcId: 2099889,
  description: 'CORE POWER PROTEIN CHOCOLATE ELITE',
  brandName: 'Core Power',
  gtinUpc: '00811620020633',
  servingSize: 414,
  servingSizeUnit: 'MLT',
  householdServingFullText: '1 Bottle',
  foodNutrients: [
    { nutrientNumber: '208', value: 56 },
    { nutrientNumber: '203', value: 10.1 },
    { nutrientNumber: '301', value: 217 },
    { nutrientNumber: '324', value: 80 },
  ],
}

const answers = (...replies: { status?: number; foods?: unknown[] }[]) => {
  const request = vi.fn<typeof fetch>()
  for (const { status = 200, foods = [] } of replies)
    request.mockResolvedValueOnce(new Response(JSON.stringify({ foods }), { status }))
  return request
}
const sent = (request: ReturnType<typeof answers>, call: number) =>
  JSON.parse(String(request.mock.calls[call][1]?.body))

afterEach(() => vi.restoreAllMocks())

describe('the brand search server', () => {
  it('reads a US label, with vitamin D turned from IU into micrograms', async () => {
    const reply = await answerBrandSearch(
      { query: 'core power' },
      'key',
      answers({ foods: [CORE_POWER, CORE_POWER, { description: 'No numbers' }] }),
    )
    if (reply.status !== 200) throw new Error('expected foods')
    expect(reply.body.foods).toHaveLength(1)
    const [shake] = reply.body.foods
    expect(shake).toMatchObject({
      name: 'Core Power Protein Chocolate Elite',
      serving: '1 bottle (414 ml)',
    })
    expect(unpackAmounts(shake.amounts)).toMatchObject({
      calories: 56,
      calciumMilligrams: 217,
      vitaminDMicrograms: 2,
    })
  })

  it('tries again with fewer words when nothing has all of them', async () => {
    const request = answers({}, { foods: [CORE_POWER] })
    const reply = await answerBrandSearch({ query: 'fairlife core power' }, 'key', request)
    expect(reply.status === 200 && reply.body.foods).toHaveLength(1)
    expect(sent(request, 1).requireAllWords).toBe(false)
  })

  it('finds a barcode however many digits it is written with, and nothing else', async () => {
    const other = { ...CORE_POWER, description: 'Other', gtinUpc: '00811620020640' }
    const request = answers({ foods: [other, CORE_POWER] })
    const reply = await answerBrandSearch({ query: '811620020633' }, 'key', request)
    expect(reply.status === 200 && reply.body.foods.map((food) => food.barcode)).toEqual([
      '00811620020633',
    ])
  })

  it('says why it cannot answer, and never sends a nonsense search', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const none = answers()
    expect((await answerBrandSearch({ query: ' ' }, 'key', none)).status).toBe(400)
    expect((await answerBrandSearch({ query: 'x'.repeat(101) }, 'key', none)).status).toBe(400)
    expect((await answerBrandSearch({ query: 'oreo' }, undefined, none)).status).toBe(503)
    expect(none).not.toHaveBeenCalled()
    const busy = answers({ status: 429 })
    expect((await answerBrandSearch({ query: 'oreo' }, 'key', busy)).status).toBe(429)
  })
})
