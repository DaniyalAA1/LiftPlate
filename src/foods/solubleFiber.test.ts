import { expect, it } from 'vitest'
import { richInSolubleFiber } from './solubleFiber.ts'

it('knows the foods with soluble fiber, and not the ones that only share a word', () => {
  for (const name of [
    'Steel Cut Oatmeal',
    'Red Kidney Beans',
    'Lentils with Spinach, Squash & Parsnips',
    'Smoked Hummus',
    'Steamed Broccoli Florets',
    'Roasted Brussels Sprouts',
  ])
    expect(richInSolubleFiber(name)).toBe(true)
  for (const name of ['Green Beans', 'Jelly Beans', 'Julienned Chicken', 'White Rice'])
    expect(richInSolubleFiber(name)).toBe(false)
})
