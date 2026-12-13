import { DINING_HALLS, findHall, hallsUsualFirst } from './diningHalls.ts'
import { Buddy } from './fun/Buddy.tsx'

type FirstHallQuestionProps = {
  onChoose: (hallId: string) => void
}

/** Asked once, before any menu is shown: the hall the student goes to most. */
export function FirstHallQuestion({ onChoose }: FirstHallQuestionProps) {
  return (
    <section className="hall-question">
      <Buddy kind="pizza" side="left" />
      <h2>Where do you usually eat?</h2>
      <p className="hint">
        The app opens to this dining hall. You can look at the others any time.
      </p>
      <div className="hall-choices">
        {DINING_HALLS.map((hall) => (
          <button key={hall.id} type="button" onClick={() => onChoose(hall.id)}>
            {hall.shortName}
          </button>
        ))}
      </div>
    </section>
  )
}

type HallPickerProps = {
  usualHallId: string
  selectedHallId: string
  onSelect: (hallId: string) => void
  onMakeUsual: (hallId: string) => void
}

/** A row of the dining halls, usual first, to switch whose menu is shown. */
export function HallPicker({
  usualHallId,
  selectedHallId,
  onSelect,
  onMakeUsual,
}: HallPickerProps) {
  const usual = findHall(usualHallId)
  const selected = findHall(selectedHallId)
  return (
    <>
      <nav className="hall-tabs" aria-label="Dining hall">
        {hallsUsualFirst(usualHallId).map((hall) => (
          <button
            key={hall.id}
            type="button"
            aria-pressed={hall.id === selectedHallId}
            onClick={() => onSelect(hall.id)}
          >
            {hall.shortName}
            {hall.id === usualHallId && (
              <>
                {' '}
                <span className="usual-label">Usual</span>
              </>
            )}
          </button>
        ))}
      </nav>
      {usual !== undefined && selected !== undefined && selected !== usual && (
        <p className="hint hall-away">
          Just for this visit. You usually eat at {usual.shortName}.{' '}
          <button type="button" className="link-button" onClick={() => onMakeUsual(selected.id)}>
            Make {selected.shortName} my usual
          </button>
        </p>
      )}
    </>
  )
}
