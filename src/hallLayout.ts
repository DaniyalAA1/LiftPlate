// How a hall is really laid out, where the university's menu data differs from what a
// student sees in person.

import type { HallDayMenu } from './menuTypes.ts'

const SALAD_BAR = 'Salad Bar'

/**
 * The station each hall's salad bar is part of, by the hall's short name. At ISR it sits
 * inside Grains & Greens (Daniyal, 2026-12-05); the other halls are not known yet, so
 * their salad bar stays a self-serve bar.
 */
const SALAD_BAR_HOST: Record<string, string> = { ISR: 'Grains & Greens' }

/**
 * The menu as the student sees it: the salad bar moved into the station it belongs to, in
 * every meal that station serves. The bar stays on its own when no meal has that station.
 * For showing the menu only: plates still build from the stations alone, since one salad
 * bar item (a kiwi, a quarter cup of broccoli) made a poor side on real ISR menus.
 */
export function arrangeStations(menu: HallDayMenu): HallDayMenu {
  const hostName = SALAD_BAR_HOST[menu.hall]
  const saladBar = menu.selfServeBars.find((bar) => bar.name === SALAD_BAR)
  if (hostName === undefined || saladBar === undefined) return menu
  const hostServed = menu.meals.some((meal) =>
    meal.stations.some((station) => station.name === hostName),
  )
  if (!hostServed) return menu
  return {
    ...menu,
    meals: menu.meals.map((meal) => ({
      ...meal,
      stations: meal.stations.map((station) => {
        if (station.name !== hostName) return station
        const ids = new Set(station.items.map((item) => item.id))
        return {
          ...station,
          items: [...station.items, ...saladBar.items.filter((item) => !ids.has(item.id))],
        }
      }),
    })),
    selfServeBars: menu.selfServeBars.filter((bar) => bar !== saladBar),
  }
}
