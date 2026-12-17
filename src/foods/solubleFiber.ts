// Foods known for soluble fiber, the kind that lowers LDL cholesterol. The National Lipid
// Association suggests 10 to 25 g a day for that, and the FDA's heart-health claim is 3 g of
// oat or barley beta-glucan a day. Dining hall labels give only total fiber, and the USDA
// lists soluble fiber for few foods, so the app cannot count grams; it prefers these foods'
// fiber when plates are otherwise close (Daniyal, 2026-12-16: "as long as they can fit into
// the calibrated recommendations").

const SOLUBLE_FIBER_FOODS = new RegExp(
  '\\b(' +
    [
      'oats?',
      'oatmeal',
      'barley',
      'beans?',
      'lentils?',
      'chickpeas?',
      'garbanzos?',
      'hummus',
      'split peas?',
      'edamame',
      'brussels sprouts?',
      'broccoli',
      'sweet potato(es)?',
      'carrots?',
      'okra',
      'eggplant',
      'avocados?',
      'guacamole',
      'apples?',
      'pears?',
      'oranges?',
      'grapefruit',
      'berries',
      'blueberries',
      'strawberries',
      'raspberries',
      'blackberries',
      'flax(seed)?',
      'chia',
      'psyllium',
    ].join('|') +
    ')\\b',
  'i',
)
// Green beans and jelly beans share the word but not the fiber.
const NOT_SOLUBLE = /\b(green beans?|string beans?|jelly beans?|coffee beans?)\b/i

/** True when a dish is made from a food known for soluble fiber. */
export function richInSolubleFiber(name: string): boolean {
  return SOLUBLE_FIBER_FOODS.test(name) && !NOT_SOLUBLE.test(name)
}
