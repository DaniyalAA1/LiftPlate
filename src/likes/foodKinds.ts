// Kinds of food a student can say they love, or never want suggested, before rating a single
// dish (Daniyal, 2026-12-15: "grilled food, chicken, turkey, Mediterranean, fruit,
// vegetables, soft serve; no plant-based chicken, but some vegan food is fine"). Each kind
// is found by words in the dish's name, or for fruit and vegetables by the dining hall's group.

type Dish = { name: string; category?: string }

type FoodKind<Id extends string> = {
  id: Id
  label: string
  matches: (dish: Dish) => boolean
}

const named = (pattern: RegExp) => (dish: Dish) => pattern.test(dish.name)

// Stand-ins for meat, so "Plant-Based Chicken" is not counted as chicken.
const MEAT_STAND_IN = /\b(plant[- ]based|vegan|meatless|impossible|beyond|chick'?n|tofurky)\b/i
const realMeat = (pattern: RegExp) => (dish: Dish) =>
  pattern.test(dish.name) && !MEAT_STAND_IN.test(dish.name)

export const LOVABLE_KINDS = [
  {
    id: 'grilled',
    label: 'Grilled food',
    matches: named(/\bgrill(ed)?\b|\bchar(red|grilled)?\b/i),
  },
  { id: 'chicken', label: 'Chicken', matches: realMeat(/\bchicken\b/i) },
  { id: 'turkey', label: 'Turkey', matches: realMeat(/\bturkey\b/i) },
  {
    id: 'fish',
    label: 'Fish and seafood',
    matches: realMeat(/\b(fish|salmon|cod|tilapia|tuna|pollock|shrimp|seafood|catfish|trout)\b/i),
  },
  { id: 'beef', label: 'Beef', matches: realMeat(/\b(beef|steak|brisket|burger)\b/i) },
  {
    id: 'mediterranean',
    label: 'Mediterranean',
    matches: named(
      /\b(mediterranean|greek(?! yogurt)|hummus|falafel|tabbouleh|pita|tzatziki|shawarma|gyros?|kebabs?|kabobs?|couscous|ras el hanout|za'?atar|lemon herb|feta|olives?|baba ganoush)\b/i,
    ),
  },
  { id: 'tofu', label: 'Tofu', matches: named(/\btofu\b/i) },
  { id: 'fruit', label: 'Fruit', matches: (dish: Dish) => dish.category === 'Fruits' },
  {
    id: 'vegetables',
    label: 'Vegetables',
    matches: (dish: Dish) => dish.category === 'Vegetables',
  },
  { id: 'softServe', label: 'Soft serve', matches: named(/\bsoft[- ]serve\b/i) },
] as const satisfies readonly FoodKind<string>[]

export const SKIPPABLE_KINDS = [
  {
    id: 'plantBasedChicken',
    label: 'Plant-based chicken',
    matches: (dish: Dish) =>
      /\bchick'?n\b/i.test(dish.name) ||
      (/\bchicken\b/i.test(dish.name) && MEAT_STAND_IN.test(dish.name)),
  },
  {
    id: 'plantBasedMeat',
    label: 'Plant-based beef and pork',
    matches: (dish: Dish) =>
      /\b(beef|burger|sausage|pork|bacon|meatballs?|ground)\b/i.test(dish.name) &&
      MEAT_STAND_IN.test(dish.name),
  },
  { id: 'pork', label: 'Pork', matches: realMeat(/\b(pork|ham|bacon|carnitas?|sausage)\b/i) },
  {
    id: 'seafood',
    label: 'Fish and seafood',
    matches: realMeat(/\b(fish|salmon|cod|tilapia|tuna|pollock|shrimp|seafood|catfish|trout)\b/i),
  },
] as const satisfies readonly FoodKind<string>[]

export type LovableKind = (typeof LOVABLE_KINDS)[number]['id']
export type SkippableKind = (typeof SKIPPABLE_KINDS)[number]['id']

/** The kinds of food a student loves, and the kinds never to suggest. */
export type FoodKindChoices = { loved: LovableKind[]; skipped: SkippableKind[] }

export const NO_FOOD_KINDS: FoodKindChoices = { loved: [], skipped: [] }

/** The loved kinds a dish is, by label, such as ["Chicken", "Grilled food"]. */
export function lovedKindsOf(choices: FoodKindChoices, dish: Dish): string[] {
  return LOVABLE_KINDS.filter((kind) => choices.loved.includes(kind.id) && kind.matches(dish)).map(
    (kind) => kind.label,
  )
}

/** The first kind of a dish the student never wants suggested, or null. */
export function skippedKindOf(choices: FoodKindChoices, dish: Dish): string | null {
  return (
    SKIPPABLE_KINDS.find((kind) => choices.skipped.includes(kind.id) && kind.matches(dish))
      ?.label ?? null
  )
}
