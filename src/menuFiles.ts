// Where each day's menu is stored: one file per hall per date, such as
// "menus/isr/2026-11-03.json". The gather script, the daily jobs, and the app all use
// these names, so the app can ask for exactly today's menu and never mistake an older
// day's for it. (Daniyal, 2026-11-02: no old menus; if today's can't be had, say so.)

/** The file holding one hall's menu for one day, given as YYYY-MM-DD. */
export function menuFilePath(hallId: string, date: string): string {
  return `menus/${hallId}/${date}.json`
}

/** The date a number of days after a YYYY-MM-DD date, also as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** The date in a menu file's path, or null if the path is not a menu file. */
export function dateOfMenuFile(path: string): string | null {
  return /^menus\/[a-z]+\/(\d{4}-\d{2}-\d{2})\.json$/.exec(path)?.[1] ?? null
}
