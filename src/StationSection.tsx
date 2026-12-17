import { useState, type CSSProperties } from 'react'
import { skippedKindOf } from './likes/foodKinds.ts'
import { isBlocked, predictLike, type LikeModel } from './likes/learning.ts'
import { useLikes } from './likes/likesContext.ts'
import { RatingScale } from './likes/RatingScale.tsx'
import { formatAmount } from './menuDisplay.ts'
import { dishPicture, stationColor } from './menuArt.ts'
import { meatKind } from './plan/redMeat.ts'
import type { MenuItem, Station } from './menuTypes.ts'
import { restrictionProblems, type Restrictions } from './profile/restrictions.ts'

function NutritionFacts({ item }: { item: MenuItem }) {
  if (item.nutrition === null) {
    return <p className="item-missing">Nutrition not available</p>
  }
  const facts = [
    { label: 'cal', value: formatAmount(item.nutrition.calories, '') },
    { label: 'protein', value: formatAmount(item.nutrition.proteinGrams, 'g') },
    { label: 'fiber', value: formatAmount(item.nutrition.fiberGrams, 'g') },
    { label: 'sugar', value: formatAmount(item.nutrition.sugarGrams, 'g') },
    { label: 'sodium', value: formatAmount(item.nutrition.sodiumMilligrams, 'mg') },
  ]
  return (
    <dl className="facts">
      {facts.map((fact) => (
        <div key={fact.label} className="fact">
          <dd>{fact.value}</dd>
          <dt>{fact.label}</dt>
        </div>
      ))}
    </dl>
  )
}

/** Groups items under their category, keeping the order the dining hall lists them in. */
function groupByCategory(items: MenuItem[]): { category: string; items: MenuItem[] }[] {
  const groups: { category: string; items: MenuItem[] }[] = []
  for (const item of items) {
    const group = groups.find((candidate) => candidate.category === item.category)
    if (group) group.items.push(item)
    else groups.push({ category: item.category, items: [item] })
  }
  return groups
}

/** What the app has learned about how much the student likes a dish, in a few words. */
function likeSummary(model: LikeModel, item: MenuItem): string | null {
  const prediction = predictLike(model, item.name, item.category)
  const score = Math.round(prediction.score * 10) / 10
  if (prediction.basis === 'rated') return `Your rating: ${score} (${prediction.detail})`
  if (prediction.basis === 'loved') return `You love: ${prediction.detail}`
  if (prediction.basis === 'similar') {
    return `Might like: ${score} (from dishes with ${prediction.detail})`
  }
  return null
}

function MenuItemRow({
  item,
  problems,
  menuDate,
}: {
  item: MenuItem
  problems: string[]
  menuDate: string
}) {
  const likes = useLikes()
  const [rating, setRating] = useState(false)
  const [justRated, setJustRated] = useState<number | null>(null)
  const hated = predictLike(likes.model, item.name).hated
  const blocked = isBlocked(likes.model, item.name)
  const skippedKind = skippedKindOf(likes.model.kinds, item)
  const allProblems = [
    ...problems,
    ...(hated ? ['you rated it 0'] : []),
    ...(blocked ? ['on your never-suggest list'] : []),
    ...(skippedKind ? [`${skippedKind.toLowerCase()}, which you skip`] : []),
  ]
  const summary = hated || blocked || skippedKind ? null : likeSummary(likes.model, item)
  const meat = meatKind(item)
  const picture = dishPicture(item.name, item.category)

  return (
    <li className={allProblems.length > 0 ? 'item item-unfit' : 'item'}>
      <div className="item-header">
        <span className="dish-picture" role="img" aria-label={picture.label}>
          {picture.emoji}
        </span>
        <p className="item-name">
          {item.name} <span className="item-serving">per {item.servingSize}</span>
          {meat && (
            <span className={`meat-tag meat-${meat}`}>
              {meat === 'red' ? 'Red meat' : 'Processed meat'}
            </span>
          )}
        </p>
        <button
          type="button"
          className="small-button"
          aria-expanded={rating}
          onClick={() => setRating((open) => !open)}
        >
          {rating ? 'Close' : 'Rate'}
        </button>
      </div>
      {allProblems.length > 0 && (
        <p className="item-problem">
          Doesn't fit: {allProblems.join(', ')}
          {blocked && (
            <>
              {' '}
              <button
                type="button"
                className="link-button"
                onClick={() => likes.actions.unblockDish(item.name)}
              >
                Suggest again
              </button>
            </>
          )}
        </p>
      )}
      <NutritionFacts item={item} />
      {(summary || justRated !== null) && (
        <div className="item-like">
          {summary && <span className="item-like-summary">{summary}</span>}
          {justRated !== null && (
            <span className="save-confirmation" role="status">
              Rated {justRated}
            </span>
          )}
        </div>
      )}
      {rating && (
        <>
          <RatingScale
            label={item.name}
            value={null}
            onChange={(value) => {
              likes.actions.rateDish(item.name, value, menuDate)
              setJustRated(value)
              setRating(false)
            }}
          />
          {!blocked && (
            <button
              type="button"
              className="link-button never-suggest"
              onClick={() => {
                likes.actions.blockDish(item.name)
                setRating(false)
              }}
            >
              Never suggest it
            </button>
          )}
        </>
      )}
    </li>
  )
}

type StationSectionProps = {
  station: Station
  /** Whether the station's items show before the student taps it. */
  startsOpen: boolean
  restrictions: Restrictions
  /** The menu day, as YYYY-MM-DD, for dating ratings given from the menu. */
  menuDate: string
}

export function StationSection({
  station,
  startsOpen,
  restrictions,
  menuDate,
}: StationSectionProps) {
  const fittingCount = station.items.filter(
    (item) => restrictionProblems(item.traits, restrictions).length === 0,
  ).length
  const someDontFit = fittingCount < station.items.length
  return (
    <details
      className="station"
      open={startsOpen}
      style={{ '--station': stationColor(station.name) } as CSSProperties}
    >
      <summary>
        <h3>{station.name}</h3>
        <span className="station-count">
          {someDontFit
            ? `${fittingCount} of ${station.items.length} fit you`
            : `${station.items.length} dishes`}
        </span>
      </summary>
      {groupByCategory(station.items).map((group) => (
        <section key={group.category}>
          <h4>{group.category}</h4>
          <ul>
            {group.items.map((item) => (
              <MenuItemRow
                key={item.id}
                item={item}
                problems={restrictionProblems(item.traits, restrictions)}
                menuDate={menuDate}
              />
            ))}
          </ul>
        </section>
      ))}
    </details>
  )
}
