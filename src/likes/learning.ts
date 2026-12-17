// Learns how much the student likes dishes from their 0–10 ratings, and predicts how
// much they will like dishes they have not rated yet.
//
// It works like a very small model: every dish and every word in a dish's name
// ("beef", "quinoa") starts at a neutral 5 and moves toward the student's real ratings
// as they add up. One rating moves it only part of the way, so a single bad night
// does not bury a dish; several consistent ratings move it nearly all the way.

import { lovedKindsOf, NO_FOOD_KINDS, skippedKindOf, type FoodKindChoices } from './foodKinds.ts'

/** One rating the student gave a dish after eating it. */
export type DishRating = {
  dishName: string
  /** 0 (hate it) to 10 (love it). */
  rating: number
  /** When it was eaten, as YYYY-MM-DD. */
  date: string
}

export type LikePrediction = {
  /** 0 to 10. */
  score: number
  /** The student's latest rating of this dish is 0, so it is not suggested. */
  hated: boolean
  /** Where the prediction came from, for showing on the menu. */
  basis: 'rated' | 'loved' | 'similar' | 'none'
  /**
   * For "rated": how many ratings; for "loved": the loved kinds it is, such as "Chicken";
   * for "similar": the liked or disliked words.
   */
  detail: string
}

export const NEUTRAL_LIKE = 5
// How many ratings' worth of "neutral" each opinion starts with. A dish needs a couple
// of ratings to move far from 5; a word, seen across many dishes, needs a few more.
const DISH_PRIOR_WEIGHT = 2
const WORD_PRIOR_WEIGHT = 3
// A dish whose ratings average this or lower, after this many ratings, is no longer
// suggested. This uses the student's own ratings, without the neutral starting point,
// because rating a dish low more than once is a clear answer.
export const LOW_LIKE_CUTOFF = 3
export const LOW_LIKE_MIN_RATINGS = 2

// Words that say nothing about taste: sizes, cooking notes, and diet labels.
const IGNORED_WORDS = new Set([
  'and',
  'with',
  'the',
  'of',
  'in',
  'on',
  'a',
  'style',
  'fresh',
  'house',
  'made',
  'homemade',
  'halal',
  'kosher',
  'jain',
  'vegan',
  'vegetarian',
  'plant',
  'based',
  'illinois',
  'grown',
  'local',
])

/** Lowercases and tidies a dish name so the same dish on different days matches. */
export function normalizeDishName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim()
}

/** The words in a dish name that might say something about taste. */
export function tasteWords(name: string): string[] {
  const words = normalizeDishName(name)
    .replace(/[^a-z\s]/g, ' ')
    .split(' ')
    .filter((word) => word.length > 2 && !IGNORED_WORDS.has(word))
  return [...new Set(words)]
}

function shrunkAverage(ratings: number[], priorWeight: number): number {
  const total = ratings.reduce((sum, rating) => sum + rating, 0)
  return (total + NEUTRAL_LIKE * priorWeight) / (ratings.length + priorWeight)
}

/** What the model has learned from all the ratings so far. */
export type LikeModel = {
  dishRatings: Map<string, number[]>
  wordRatings: Map<string, number[]>
  /** Dishes the student said never to suggest, by normalized name. */
  blocked: Set<string>
  /** Kinds of food the student loves, and kinds never to suggest, from the profile. */
  kinds: FoodKindChoices
}

// An unrated dish of a kind the student loves starts here: liked, though short of a dish
// they rated highly, so their own ratings still lead.
export const LOVED_LIKE = 7

/**
 * Learns from the ratings. Blocked dishes are kept apart from ratings on purpose: saying
 * "not for me" about Vegan Ground Beef should not teach the app to dislike real beef.
 */
export function learnLikes(
  ratings: DishRating[],
  blockedDishes: string[] = [],
  kinds: FoodKindChoices = NO_FOOD_KINDS,
): LikeModel {
  const dishRatings = new Map<string, number[]>()
  const wordRatings = new Map<string, number[]>()
  for (const { dishName, rating } of ratings) {
    const key = normalizeDishName(dishName)
    dishRatings.set(key, [...(dishRatings.get(key) ?? []), rating])
    for (const word of tasteWords(dishName)) {
      wordRatings.set(word, [...(wordRatings.get(word) ?? []), rating])
    }
  }
  return {
    dishRatings,
    wordRatings,
    blocked: new Set(blockedDishes.map(normalizeDishName)),
    kinds,
  }
}

/** Whether the student put this dish on their never-suggest list. */
export function isBlocked(model: LikeModel, dishName: string): boolean {
  return model.blocked.has(normalizeDishName(dishName))
}

/** Predicts how much the student will like a dish, from 0 to 10. */
export function predictLike(model: LikeModel, dishName: string, category?: string): LikePrediction {
  const own = model.dishRatings.get(normalizeDishName(dishName))
  if (own && own.length > 0) {
    const plural = own.length === 1 ? 'rating' : 'ratings'
    return {
      score: shrunkAverage(own, DISH_PRIOR_WEIGHT),
      // The latest rating decides: a dish rated 0 and later rated higher is back.
      hated: own[own.length - 1] === 0,
      basis: 'rated',
      detail: `${own.length} ${plural}`,
    }
  }

  const fromWords = predictFromWords(model, dishName)
  const loved = lovedKindsOf(model.kinds, { name: dishName, category })
  if (loved.length > 0 && fromWords.score < LOVED_LIKE) {
    return { score: LOVED_LIKE, hated: false, basis: 'loved', detail: loved.join(', ') }
  }
  return fromWords
}

/** A dish's predicted like from the words it shares with rated dishes. */
function predictFromWords(model: LikeModel, dishName: string): LikePrediction {
  const known = tasteWords(dishName)
    .map((word) => ({ word, ratings: model.wordRatings.get(word) }))
    .filter((entry): entry is { word: string; ratings: number[] } => entry.ratings !== undefined)
  if (known.length === 0) {
    return { score: NEUTRAL_LIKE, hated: false, basis: 'none', detail: '' }
  }
  const wordScores = known.map((entry) => ({
    word: entry.word,
    score: shrunkAverage(entry.ratings, WORD_PRIOR_WEIGHT),
  }))
  const score = wordScores.reduce((sum, entry) => sum + entry.score, 0) / wordScores.length
  return {
    score,
    hated: false,
    basis: 'similar',
    detail: wordScores.map((entry) => entry.word).join(', '),
  }
}

/**
 * Whether a dish should be left out of suggestions: on the never-suggest list, a kind the
 * student skips, hated, or rated low again and again.
 */
export function isUnwanted(model: LikeModel, dishName: string): boolean {
  if (isBlocked(model, dishName)) return true
  if (skippedKindOf(model.kinds, { name: dishName }) !== null) return true
  const own = model.dishRatings.get(normalizeDishName(dishName)) ?? []
  if (own.length > 0 && own[own.length - 1] === 0) return true
  const average = own.reduce((sum, rating) => sum + rating, 0) / own.length
  return own.length >= LOW_LIKE_MIN_RATINGS && average <= LOW_LIKE_CUTOFF
}
