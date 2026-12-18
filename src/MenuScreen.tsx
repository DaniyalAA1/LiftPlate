import { useEffect, useRef, useState } from 'react'
import { findHall } from './diningHalls.ts'
import { FirstHallQuestion, HallPicker } from './HallPicker.tsx'
import {
  campusClock,
  formatGatheredAt,
  formatMenuDate,
  pickDefaultMealName,
} from './menuDisplay.ts'
import { arrangeStations } from './hallLayout.ts'
import { mealByHours } from './plan/mealTiming.ts'
import { useCampusMinutes } from './useCampusMinutes.ts'
import { fetchMenu } from './menuLoading.ts'
import type { HallDayMenu } from './menuTypes.ts'
import { useLikes } from './likes/likesContext.ts'
import { mealsToRate } from './likes/likesStorage.ts'
import { RatingPrompt } from './likes/RatingPrompt.tsx'
import { SuggestedPlate } from './plan/SuggestedPlate.tsx'
import { HomeScreen } from './home/HomeScreen.tsx'
import { WeekPlanView } from './plan/WeekPlanView.tsx'
import { WholeDayPlan } from './plan/WholeDay.tsx'
import type { Profile } from './profile/profileTypes.ts'
import {
  describeRestrictions,
  hasRestrictions,
  NO_RESTRICTIONS,
  type Restrictions,
} from './profile/restrictions.ts'
import { StationSection } from './StationSection.tsx'
import { plannedSnacksPerDay } from './tracker/snacks.ts'

// An installed app can stay open for days, so returning to it after this long loads the menu
// again, in case it changed, and picks the meal for the new time of day. Saved menus may be
// reused for five minutes anyway (see api/refresh-menu.ts).
const MENU_REFRESH_MILLISECONDS = 5 * 60 * 1000
// The university's own menu site, for when the app does not have today's menu.
const UNIVERSITY_MENU_SITE = 'https://eatsmart.housing.illinois.edu/NetNutrition/46'

type CampusClock = ReturnType<typeof campusClock>

type LoadState =
  | { status: 'loading' }
  // No connection, or the menu store did not answer.
  | { status: 'failed' }
  // The store has no menu for today. The app never shows another day's in its place.
  | { status: 'notAvailable' }
  // The clock is read once, when the menu arrives, so the screen does not shift while in use.
  | { status: 'loaded'; menu: HallDayMenu; clock: CampusClock }

type MenuScreenProps = {
  profile: Profile | null
  /** Switches to the Profile screen, for students who have not set one up yet. */
  onOpenProfile: () => void
  /** Saves a change made from the Menu, such as which meals start on "To go". */
  onSaveProfile: (profile: Profile) => boolean
  /** The hall the student usually eats at, or null before they have said. */
  usualHallId: string | null
  onChooseUsualHall: (hallId: string) => void
  /** Hears which menu is on screen (null while none is), so Clark can answer about it. */
  onMenuShown?: (menu: HallDayMenu | null) => void
}

type MenuViewProps = Pick<MenuScreenProps, 'profile' | 'onOpenProfile' | 'onSaveProfile'> & {
  menu: HallDayMenu
  clock: CampusClock
}

function RestrictionsNotice({ restrictions }: { restrictions: Restrictions }) {
  if (!hasRestrictions(restrictions)) return null
  const strictAllergy = restrictions.celiac || restrictions.avoid.length > 0
  return (
    <div className="restrictions-notice" role="note">
      <p>
        <strong>Your restrictions:</strong> {describeRestrictions(restrictions)}. Dishes that don't
        fit are dimmed and say why.
      </p>
      {strictAllergy && (
        <p>
          Labels can't rule out cross-contact. With celiac disease or a severe allergy, start at
          Inclusive Solutions, which avoids the major allergens and gluten, and check with staff.
        </p>
      )}
    </div>
  )
}

/** Asks about the oldest logged meal still waiting for a rating, if any. */
function MealsToRate() {
  const likes = useLikes()
  const [thanked, setThanked] = useState(false)
  const waiting = mealsToRate(likes.data, likes.moment)
  if (waiting.length === 0) {
    return thanked ? (
      <p className="save-confirmation" role="status">
        Thanks. Your suggestions will use these ratings.
      </p>
    ) : null
  }
  const meal = waiting[0]
  return (
    <RatingPrompt
      key={meal.id}
      meal={meal}
      onSave={(ratings) => {
        likes.actions.rateMeal(meal.id, ratings)
        setThanked(true)
      }}
      onSkip={() => likes.actions.skipMeal(meal.id)}
    />
  )
}

function MenuView({ menu, clock, profile, onOpenProfile, onSaveProfile }: MenuViewProps) {
  const restrictions = profile?.restrictions ?? NO_RESTRICTIONS
  const [selectedMealName, setSelectedMealName] = useState(
    () =>
      mealByHours(
        menu.hours,
        menu.meals.map((meal) => meal.name),
        clock.minutes,
      ) ?? pickDefaultMealName(menu.meals, clock.hour),
  )
  const nowMinutes = useCampusMinutes(clock.minutes)
  const selectedMeal = menu.meals.find((meal) => meal.name === selectedMealName)
  // The dishes are listed as the hall is laid out in person (ISR's salad bar sits inside
  // Grains & Greens); plates are still built from the menu as the university lists it.
  const shownMenu = arrangeStations(menu)
  const shownStations =
    shownMenu.meals.find((meal) => meal.name === selectedMealName)?.stations ?? []
  const [showWholeDay, setShowWholeDay] = useState(false)
  // Snacks chosen on the Whole day, for this visit; until then, the profile's routine.
  const [snacksChosen, setSnacksChosen] = useState<number | null>(null)
  const snacksPerDay = snacksChosen ?? (profile ? plannedSnacksPerDay(profile.snacking) : 0)
  const wholeDayOffered =
    profile !== null &&
    profile.mealsEaten.some((name) => menu.meals.some((meal) => meal.name === name))

  return (
    <>
      <p className="menu-date">
        {formatMenuDate(menu.date)}
        <span className="menu-updated"> · {formatGatheredAt(menu.gatheredAt, menu.date)}</span>
      </p>

      {selectedMeal === undefined ? (
        <>
          <MealsToRate />
          <p className="notice">No meals are posted for this day.</p>
          <RestrictionsNotice restrictions={restrictions} />
        </>
      ) : (
        <>
          <nav className="meal-tabs" aria-label="Meal">
            {menu.meals.map((meal) => (
              <button
                key={meal.name}
                type="button"
                aria-pressed={!showWholeDay && meal.name === selectedMeal.name}
                onClick={() => {
                  setSelectedMealName(meal.name)
                  setShowWholeDay(false)
                }}
              >
                {meal.name}
              </button>
            ))}
            {wholeDayOffered && (
              <button
                type="button"
                aria-pressed={showWholeDay}
                onClick={() => setShowWholeDay(true)}
              >
                Whole day
              </button>
            )}
          </nav>
          <MealsToRate />
        </>
      )}

      {selectedMeal !== undefined && showWholeDay && profile !== null && (
        <WholeDayPlan
          menu={menu}
          profile={profile}
          snacksPerDay={snacksPerDay}
          onChangeSnacks={setSnacksChosen}
          onOpenMeal={(mealName) => {
            setSelectedMealName(mealName)
            setShowWholeDay(false)
            window.scrollTo?.({ top: 0 })
          }}
        />
      )}

      {selectedMeal !== undefined && !showWholeDay && (
        <>
          <SuggestedPlate
            meal={selectedMeal}
            selfServeBars={menu.selfServeBars}
            menuDate={menu.date}
            profile={profile}
            onOpenProfile={onOpenProfile}
            onSaveProfile={onSaveProfile}
            hallName={menu.hall}
            dayMeals={menu.meals}
            snacksPerDay={snacksChosen ?? undefined}
            hours={menu.hours}
            nowMinutes={nowMinutes}
          />
          <h2>All dishes</h2>
          <RestrictionsNotice restrictions={restrictions} />
          <p className="hint">Nutrition is per serving. Tap a station to hide or show it.</p>
          {shownStations.map((station) => (
            // The key includes the meal so a station reopens when the meal changes.
            <StationSection
              key={`${selectedMeal.name}-${station.name}`}
              station={station}
              startsOpen
              restrictions={restrictions}
              menuDate={menu.date}
            />
          ))}
        </>
      )}

      {shownMenu.selfServeBars.length > 0 && (
        <>
          <h2>Self-serve bars</h2>
          {shownMenu.selfServeBars.map((bar) => (
            <StationSection
              key={bar.name}
              station={bar}
              startsOpen={false}
              restrictions={restrictions}
              menuDate={menu.date}
            />
          ))}
        </>
      )}
    </>
  )
}

/** Asks for the student's usual hall the first time, then shows that hall's menu. */
export function MenuScreen({ usualHallId, onChooseUsualHall, ...menuProps }: MenuScreenProps) {
  // Looking at another hall is just for this visit; the usual hall stays the default.
  const [selectedHallId, setSelectedHallId] = useState(usualHallId)
  // Home & out is kept between visits, so over break the Menu opens on it.
  const [view, setView] = useState<MenuView>(loadMenuView)
  function show(next: MenuView) {
    setView(next)
    saveMenuView(next)
  }

  if (usualHallId === null || selectedHallId === null) {
    return (
      <FirstHallQuestion
        onChoose={(hallId) => {
          onChooseUsualHall(hallId)
          setSelectedHallId(hallId)
        }}
      />
    )
  }
  return (
    <>
      <nav className="segmented today-view-switch" aria-label="Show">
        <button type="button" aria-pressed={view === 'today'} onClick={() => show('today')}>
          Today's menu
        </button>
        <button type="button" aria-pressed={view === 'week'} onClick={() => show('week')}>
          Week plan
        </button>
        <button type="button" aria-pressed={view === 'home'} onClick={() => show('home')}>
          Home & out
        </button>
      </nav>
      {view === 'home' ? (
        <HomeScreen profile={menuProps.profile} onOpenProfile={menuProps.onOpenProfile} />
      ) : (
        <HallViews
          view={view}
          usualHallId={usualHallId}
          selectedHallId={selectedHallId}
          onSelect={setSelectedHallId}
          onChooseUsualHall={onChooseUsualHall}
          menuProps={menuProps}
        />
      )}
    </>
  )
}

type MenuView = 'today' | 'week' | 'home'
const MENU_VIEW_KEY = 'menu-view-v1'

function loadMenuView(): MenuView {
  try {
    return localStorage.getItem(MENU_VIEW_KEY) === 'home' ? 'home' : 'today'
  } catch {
    return 'today'
  }
}

function saveMenuView(view: MenuView) {
  try {
    localStorage.setItem(MENU_VIEW_KEY, view)
  } catch {
    // Private browsing may refuse; the choice then lasts only this visit.
  }
}

function HallViews({
  view,
  usualHallId,
  selectedHallId,
  onSelect,
  onChooseUsualHall,
  menuProps,
}: {
  view: 'today' | 'week'
  usualHallId: string
  selectedHallId: string
  onSelect: (hallId: string) => void
  onChooseUsualHall: (hallId: string) => void
  menuProps: Omit<MenuScreenProps, 'usualHallId' | 'onChooseUsualHall'>
}) {
  return (
    <>
      <HallPicker
        usualHallId={usualHallId}
        selectedHallId={selectedHallId}
        onSelect={onSelect}
        onMakeUsual={onChooseUsualHall}
      />
      {/* The key starts each hall fresh, since halls serve different meals. */}
      {view === 'today' ? (
        <HallMenu key={selectedHallId} hallId={selectedHallId} {...menuProps} />
      ) : (
        <WeekPlanView
          key={selectedHallId}
          hallId={selectedHallId}
          profile={menuProps.profile}
          onOpenProfile={menuProps.onOpenProfile}
        />
      )}
    </>
  )
}

type HallMenuProps = Pick<
  MenuScreenProps,
  'profile' | 'onOpenProfile' | 'onSaveProfile' | 'onMenuShown'
> & {
  hallId: string
}

/** One hall's menu for the day: loads it, then shows one meal at a time by station. */
function HallMenu({ hallId, profile, onOpenProfile, onSaveProfile, onMenuShown }: HallMenuProps) {
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const shownMenu = loadState.status === 'loaded' ? loadState.menu : null

  useEffect(() => {
    onMenuShown?.(shownMenu)
  }, [shownMenu, onMenuShown])
  const [attempt, setAttempt] = useState(0)
  const loadedAt = useRef(0)
  const hallName = findHall(hallId)?.shortName ?? 'dining hall'

  useEffect(() => {
    let cancelled = false
    const clock = campusClock(new Date())
    fetchMenu(hallId, clock.date)
      .then((menu) => {
        if (cancelled) return
        loadedAt.current = Date.now()
        setLoadState(menu === null ? { status: 'notAvailable' } : { status: 'loaded', menu, clock })
      })
      .catch((error: unknown) => {
        console.error('Could not load the menu', error)
        if (cancelled) return
        // With no signal on return, today's menu already on screen is better than an error,
        // but a menu from an earlier day is not kept.
        setLoadState((current) =>
          current.status === 'loaded' && current.menu.date === clock.date
            ? current
            : { status: 'failed' },
        )
      })
    return () => {
      cancelled = true
    }
  }, [hallId, attempt])

  useEffect(() => {
    function onReturn() {
      const away = Date.now() - loadedAt.current
      if (document.visibilityState === 'visible' && away >= MENU_REFRESH_MILLISECONDS) {
        setAttempt((previous) => previous + 1)
      }
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [])

  function retry() {
    setLoadState({ status: 'loading' })
    setAttempt((previous) => previous + 1)
  }

  return (
    <>
      {loadState.status === 'loading' && <p role="status">Loading the menu…</p>}
      {loadState.status === 'failed' && (
        <div className="notice" role="alert">
          <p>The menu could not be loaded. Check your connection and try again.</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {loadState.status === 'notAvailable' && (
        <div className="notice" role="alert">
          <p>
            <strong>Today's {hallName} menu isn't available in the app.</strong> The app gathers
            menus from the university's site early each morning. Either today's isn't posted there,
            or gathering it failed. The app won't show an older menu in its place.
          </p>
          <p>
            <a href={UNIVERSITY_MENU_SITE} target="_blank" rel="noreferrer">
              See menus on the university's site
            </a>
          </p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {loadState.status === 'loaded' && (
        <MenuView
          key={`${loadState.menu.date}-${loadState.clock.hour}`}
          menu={loadState.menu}
          clock={loadState.clock}
          profile={profile}
          onOpenProfile={onOpenProfile}
          onSaveProfile={onSaveProfile}
        />
      )}
    </>
  )
}
