// The dining halls the app gathers menus for, and the hall a student usually eats at.
// The gathering script and the app both use this list, so they name the halls the same way.

export type DiningHall = {
  /** Used in data file names, such as "isr.json". */
  id: string
  /** Short name for buttons, as students say it. */
  shortName: string
  /** The name the university's nutrition site lists the hall under. */
  siteName: string
  /** The hall's number on the university's hours page (web.housing.illinois.edu/diningmenus). */
  hoursId: string
}

export const DINING_HALLS: readonly DiningHall[] = [
  { id: 'ike', shortName: 'Ikenberry', siteName: 'Ikenberry Dining Center (Ike)', hoursId: '1' },
  { id: 'isr', shortName: 'ISR', siteName: 'Illinois Street Dining Center (ISR)', hoursId: '3' },
  { id: 'lar', shortName: 'LAR', siteName: 'Lincoln Avenue Dining Hall (LAR)', hoursId: '5' },
  { id: 'par', shortName: 'PAR', siteName: 'Pennsylvania Avenue Dining Hall (PAR)', hoursId: '2' },
]

export function findHall(id: string | null): DiningHall | undefined {
  return DINING_HALLS.find((hall) => hall.id === id)
}

/** The halls in button order: the student's usual hall first, then the rest as listed. */
export function hallsUsualFirst(usualHallId: string | null): DiningHall[] {
  const usual = findHall(usualHallId)
  return usual === undefined
    ? [...DINING_HALLS]
    : [usual, ...DINING_HALLS.filter((hall) => hall !== usual)]
}

export const USUAL_HALL_KEY = 'usual-hall-v1'

/** The hall the student usually eats at, or null if they have not picked one. */
export function loadUsualHallId(): string | null {
  try {
    return findHall(localStorage.getItem(USUAL_HALL_KEY))?.id ?? null
  } catch {
    return null
  }
}

/** Saves the usual hall. Returns false if the browser refused, such as in private mode. */
export function saveUsualHallId(hallId: string): boolean {
  try {
    localStorage.setItem(USUAL_HALL_KEY, hallId)
    return true
  } catch {
    return false
  }
}
