const RATINGS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

type RatingScaleProps = {
  /** What is being rated, for screen readers, such as "Beef Bulgogi". */
  label: string
  value: number | null
  onChange: (rating: number) => void
}

/** A row of 0–10 buttons. 0 means "I hate this" and hides the dish from suggestions. */
export function RatingScale({ label, value, onChange }: RatingScaleProps) {
  return (
    <div className="rating-scale" role="group" aria-label={`Rate ${label} from 0 to 10`}>
      {RATINGS.map((rating) => (
        <button
          key={rating}
          type="button"
          aria-label={`${label}: ${rating}`}
          aria-pressed={value === rating}
          onClick={() => onChange(rating)}
        >
          {rating}
        </button>
      ))}
      <span className="rating-scale-ends" aria-hidden="true">
        <span>0 = hate it</span>
        <span>10 = love it</span>
      </span>
    </div>
  )
}
