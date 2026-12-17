import { useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'

/**
 * The dishes the student said never to suggest, from "Not for me" on a plate or "Never
 * suggest it" on the Menu, each with a way to take it back. Changes save right away.
 */
export function NeverSuggestSection() {
  const likes = useLikes()
  const blocked = likes.data.blocked
  const [justRemoved, setJustRemoved] = useState<string | null>(null)

  return (
    <section className="backup-card" aria-labelledby="never-suggest-heading">
      <h2 id="never-suggest-heading">Never suggest</h2>
      {blocked.length === 0 ? (
        <p>
          No dishes yet. Tap "Not for me" under a dish in a suggested plate, and it is never
          suggested again, at any hall.
        </p>
      ) : (
        <>
          <p>
            These dishes are left out of every suggested plate, the Whole day, and the Week plan.
            The Menu still lists them.
          </p>
          <ul className="never-suggest-list">
            {blocked.map((dishName) => (
              <li key={dishName}>
                <span>{dishName}</span>
                <button
                  type="button"
                  className="small-button"
                  aria-label={`Remove ${dishName}, so it can be suggested again`}
                  onClick={() => {
                    likes.actions.unblockDish(dishName)
                    setJustRemoved(dishName)
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {justRemoved && (
        <p className="save-confirmation" role="status">
          {justRemoved} can be suggested again.
        </p>
      )}
    </section>
  )
}
