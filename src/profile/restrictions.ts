// Dietary restrictions and the rules that check a dish against them. Restrictions are
// strict: a dish that breaks one is marked, never just ranked lower.
//
// The dining halls tag every item. Allergen tags say what a dish contains ("Eggs").
// Diet tags say a dish fits a diet ("Jain", "Vegan"). So allergies exclude dishes
// with a tag, and diets require one, which never guesses that an untagged dish fits.

export type DietId = 'vegetarian' | 'vegan' | 'halal' | 'kosher' | 'jain' | 'noPork'

/** Tags the dining halls use for what a dish contains. */
export const AVOIDABLE_TAGS = [
  'Milk',
  'Eggs',
  'Fish',
  'Shellfish',
  'Peanuts',
  'Tree Nuts',
  'Soy',
  'Wheat',
  'Gluten',
  'Sesame',
  'Corn',
  'Coconut',
  'Sulfites',
  'Alcohol',
  'Gelatin',
  'Red Dye',
  'MSG',
] as const
export type AvoidableTag = (typeof AVOIDABLE_TAGS)[number]

export type Restrictions = {
  diets: DietId[]
  avoid: AvoidableTag[]
  /** Celiac disease: no gluten or wheat, plus a warning about cross-contact. */
  celiac: boolean
  /**
   * Lactose intolerance. The halls only tag dairy as "Milk", so this marks the same
   * dishes as a milk allergy, but says "dairy (lactose)" instead of naming an allergy.
   */
  lactoseIntolerant: boolean
}

export const NO_RESTRICTIONS: Restrictions = {
  diets: [],
  avoid: [],
  celiac: false,
  lactoseIntolerant: false,
}

export const DIETS: { value: DietId; label: string }[] = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'halal', label: 'Halal' },
  { value: 'kosher', label: 'Kosher' },
  { value: 'jain', label: 'Jain' },
  { value: 'noPork', label: 'No pork' },
]

const MEAT_FREE_TAGS = ['Vegetarian', 'Vegan']

function hasAny(traits: string[], tags: string[]): boolean {
  return tags.some((tag) => traits.includes(tag))
}

/**
 * Lists why a dish does not fit the restrictions, in plain words such as
 * "contains eggs" or "not marked Jain". An empty list means the dish fits.
 */
export function restrictionProblems(traits: string[], restrictions: Restrictions): string[] {
  const problems = new Set<string>()
  const meatFree = hasAny(traits, MEAT_FREE_TAGS)

  for (const diet of restrictions.diets) {
    switch (diet) {
      case 'vegetarian':
        if (!meatFree) problems.add('not marked vegetarian')
        break
      case 'vegan':
        if (!traits.includes('Vegan')) problems.add('not marked vegan')
        break
      case 'halal':
        // The halls tag only meat as Halal, so meat-free dishes without alcohol fit too.
        if (traits.includes('Alcohol')) problems.add('contains alcohol')
        else if (!traits.includes('Halal') && !meatFree) problems.add('not marked halal')
        break
      case 'kosher':
        if (!traits.includes('Kosher')) problems.add('not marked kosher')
        break
      case 'jain':
        if (!traits.includes('Jain')) problems.add('not marked Jain')
        break
      case 'noPork':
        if (traits.includes('Pork')) problems.add('contains pork')
        // Gelatin is often made from pork.
        if (traits.includes('Gelatin')) problems.add('contains gelatin')
        break
    }
  }

  if (restrictions.lactoseIntolerant && traits.includes('Milk')) {
    problems.add('contains dairy (lactose)')
  }

  const avoided: string[] = [...restrictions.avoid]
  if (restrictions.celiac) avoided.push('Gluten', 'Wheat')
  for (const tag of avoided) {
    if (traits.includes(tag)) problems.add(`contains ${tag === 'MSG' ? 'MSG' : tag.toLowerCase()}`)
  }
  return [...problems]
}

export function hasRestrictions(restrictions: Restrictions): boolean {
  return (
    restrictions.diets.length > 0 ||
    restrictions.avoid.length > 0 ||
    restrictions.celiac ||
    restrictions.lactoseIntolerant
  )
}

/** A short summary such as "Halal, no eggs, celiac". */
export function describeRestrictions(restrictions: Restrictions): string {
  const parts = [
    ...restrictions.diets.map(
      (diet) => DIETS.find((option) => option.value === diet)?.label ?? diet,
    ),
    ...restrictions.avoid.map((tag) => `no ${tag === 'MSG' ? 'MSG' : tag.toLowerCase()}`),
    ...(restrictions.celiac ? ['celiac (no gluten)'] : []),
    ...(restrictions.lactoseIntolerant ? ['lactose intolerant'] : []),
  ]
  return parts.join(', ')
}
