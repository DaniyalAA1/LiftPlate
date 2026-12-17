// The calories logged each day over a stretch of time, counted the same way as the Today
// tab's week, so the Trends tab can put eating beside weight.

import type { LoggedMeal } from '../likes/likesStorage.ts'
import { weekStart } from '../plan/redMeat.ts'
import type { Profile } from '../profile/profileTypes.ts'
import type { FoodEntry } from '../tracker/foodLog.ts'
import { addDays, DAYS_PER_WEEK, weekReport } from '../tracker/weekReport.ts'
import type { WorkoutEntry } from '../tracker/workouts.ts'

export type CalorieDay = {
  date: string
  eaten: number
  target: number
  /** Today is still going, so its total is not final. */
  isToday: boolean
}

type Logs = { loggedMeals: LoggedMeal[]; foods: FoodEntry[]; workouts: WorkoutEntry[] }

/** Each day from `from` to `today` with food logged, oldest first. */
export function calorieHistory(
  profile: Profile,
  from: string,
  today: string,
  logs: Logs,
): CalorieDay[] {
  const days: CalorieDay[] = []
  for (let monday = weekStart(from); monday <= today; monday = addDays(monday, DAYS_PER_WEEK)) {
    for (const day of weekReport(profile, monday, today, logs).days) {
      if (day.date < from || day.when === 'future' || !day.logged) continue
      days.push({
        date: day.date,
        eaten: Math.round(day.eaten),
        target: day.target ?? 0,
        isToday: day.when === 'today',
      })
    }
  }
  return days
}
