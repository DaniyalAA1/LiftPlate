import { useEffect, useMemo, useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import { campusClock } from '../menuDisplay.ts'
import { addDays } from '../menuFiles.ts'
import { fetchMenu } from '../menuLoading.ts'
import type { HallDayMenu } from '../menuTypes.ts'
import type { Profile } from '../profile/profileTypes.ts'
import { useFoodLog } from '../tracker/foodLogContext.ts'
import { useWorkoutLog } from '../tracker/workoutLogContext.ts'
import { useCampusDate } from '../useCampusDate.ts'
import {
  mainOf,
  mealKey,
  planWeekByDay,
  WEEK_PLAN_DAYS,
  type WeekChoice,
  type WeekPlanDay,
} from './weekPlan.ts'
import { loadWeekPlan, saveWeekPlan, type PlannedMain } from './weekPlanStorage.ts'

/** Each menu by hall and day, such as "isr 2026-12-14"; null when it is not posted. */
type Menus = Record<string, HallDayMenu | null>

const menuKey = (hallId: string, date: string) => `${hallId} ${date}`

/** Downloads every menu the plan needs: the usual hall's week, and other halls as chosen. */
function useMenus(needed: string[]) {
  const [menus, setMenus] = useState<Menus>({})
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())
  const missing = needed.filter((key) => !(key in menus) && !failed.has(key))
  const missingList = missing.join('|')
  useEffect(() => {
    if (missingList === '') return
    let cancelled = false
    const keys = missingList.split('|')
    Promise.all(
      keys.map((key) => {
        const [hallId, date] = key.split(' ')
        return fetchMenu(hallId, date).then(
          (menu) => ({ key, menu, failed: false }),
          (error: unknown) => {
            console.error(`Could not load the menu for ${key}`, error)
            return { key, menu: null, failed: true }
          },
        )
      }),
    ).then((results) => {
      if (cancelled) return
      const loaded = results.filter((result) => !result.failed)
      setMenus((current) => ({
        ...current,
        ...Object.fromEntries(loaded.map(({ key, menu }) => [key, menu])),
      }))
      setFailed((current) => {
        const failures = results.filter((result) => result.failed).map((result) => result.key)
        return failures.length === 0 ? current : new Set([...current, ...failures])
      })
    })
    return () => {
      cancelled = true
    }
  }, [missingList])
  return {
    menus,
    loading: missing.length > 0,
    failedCount: needed.filter((key) => failed.has(key)).length,
    retry: () => setFailed(new Set()),
  }
}

export type WeekPlanState = {
  today: string
  /** The days planned so far, in order; fewer than seven while the plan is being made. */
  days: WeekPlanDay[]
  loading: boolean
  planning: boolean
  /** Menus that could not be downloaded, as opposed to not posted yet. */
  failedMenus: number
  retry: () => void
  choices: Record<string, WeekChoice>
  /** Changes one meal; null goes back to the suggested plate at the usual hall. */
  choose: (date: string, mealName: string, choice: WeekChoice | null) => void
}

/** The plan for today and the next six days, kept up to date as things are logged. */
export function useWeekPlan(hallId: string, profile: Profile): WeekPlanState {
  const likes = useLikes()
  const foodLog = useFoodLog()
  const workoutLog = useWorkoutLog()
  const today = useCampusDate()
  const [choices, setChoices] = useState(() => loadWeekPlan(today).choices)

  const dates = useMemo(
    () => Array.from({ length: WEEK_PLAN_DAYS }, (_, offset) => addDays(today, offset)),
    [today],
  )
  const needed = useMemo(() => {
    const keys = new Set(dates.map((date) => menuKey(hallId, date)))
    for (const [key, choice] of Object.entries(choices)) {
      const date = key.slice(0, 10)
      if (choice.hallId && dates.includes(date)) keys.add(menuKey(choice.hallId, date))
    }
    return [...keys]
  }, [dates, hallId, choices])
  const { menus, loading, failedCount, retry } = useMenus(needed)

  const [days, setDays] = useState<WeekPlanDay[]>([])
  const [planning, setPlanning] = useState(true)
  const { data: likesData, model: likesModel } = likes
  const { entries: foods } = foodLog
  const { entries: workouts } = workoutLog

  useEffect(() => {
    if (loading) return
    const planner = planWeekByDay({
      menuFor: (hall, date) => menus[menuKey(hall, date)] ?? null,
      hallId,
      today,
      nowMinutes: campusClock(new Date()).minutes,
      profile,
      likesData,
      likesModel,
      foods,
      workouts,
      choices,
    })
    const planned: WeekPlanDay[] = []
    let timer = window.setTimeout(planNextDay, 0)
    // One day at a time, letting the phone draw and answer taps in between.
    function planNextDay() {
      const next = planner.next()
      if (next.done) {
        setPlanning(false)
        saveWeekPlan({ choices, planned: plannedMains(planned) })
        return
      }
      planned.push(next.value)
      // Days from the last plan stay on screen until their new version is ready.
      setDays((current) => [...planned, ...current.slice(planned.length)])
      setPlanning(true)
      timer = window.setTimeout(planNextDay, 0)
    }
    return () => window.clearTimeout(timer)
  }, [loading, menus, hallId, today, profile, likesData, likesModel, foods, workouts, choices])

  function choose(date: string, mealName: string, choice: WeekChoice | null) {
    const key = mealKey(date, mealName)
    const { [key]: _previous, ...others } = choices
    const updated = choice === null ? others : { ...others, [key]: choice }
    setChoices(updated)
    // Saved right away, so closing the app while it replans does not lose the change.
    saveWeekPlan({ ...loadWeekPlan(today), choices: updated })
  }

  return { today, days, loading, planning, failedMenus: failedCount, retry, choices, choose }
}

function plannedMains(days: WeekPlanDay[]): Record<string, PlannedMain> {
  const mains: Record<string, PlannedMain> = {}
  for (const day of days)
    for (const meal of day.meals)
      if (meal.status === 'planned')
        mains[mealKey(day.date, meal.mealName)] = {
          hallId: meal.hallId,
          main: mainOf(meal.plate),
        }
  return mains
}
