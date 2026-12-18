import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import { NotSyncingNote } from './account/NotSyncingNote.tsx'
import { AccountSection } from './account/AccountSection.tsx'
import { AccountGate } from './account/AccountScreens.tsx'
import type { AccountData } from './account/accountData.ts'
import { useAccount } from './account/useAccount.ts'
import { loadUsualHallId, saveUsualHallId } from './diningHalls.ts'
import { InstallCard } from './install/InstallCard.tsx'
import { UpdateCard } from './install/UpdateCard.tsx'
import { useAppUpdate } from './install/useAppUpdate.ts'
import { useInstallPrompt } from './install/useInstallPrompt.ts'
import { learnLikes } from './likes/learning.ts'
import { LikesContext, type LikesState } from './likes/likesContext.ts'
import {
  loadLikes,
  logMeal,
  rateDish,
  blockDish,
  unblockDish,
  rateMeal,
  mergeBlocked,
  saveLikes,
  skipMeal,
  changeMeal,
  unlogMeal,
  markLongLine,
  chooseTreatFor,
  type LikesData,
} from './likes/likesStorage.ts'
import { MenuScreen } from './MenuScreen.tsx'
import type { HallDayMenu } from './menuTypes.ts'
import { ClearProfileSection } from './profile/ClearProfileSection.tsx'
import type { Backup } from './profile/profileBackup.ts'
import { clearProfile, loadProfile, saveProfile } from './profile/profileStorage.ts'
import { ProfileScreen } from './profile/ProfileScreen.tsx'
import { TabBar, type ScreenId } from './TabBar.tsx'
import {
  addFood,
  addFoods,
  changeFood,
  loadFoodLog,
  removeFood,
  saveFoodLog,
  type FoodEntry,
} from './tracker/foodLog.ts'
import { FoodLogContext, type FoodLogState } from './tracker/foodLogContext.ts'
import {
  loadSavedFoods,
  saveFood,
  saveSavedFoods,
  unsaveFood,
  type SavedFood,
} from './tracker/savedFoods.ts'
import { fillMealNutrients } from './tracker/nutrients.ts'
import { TodayScreen } from './tracker/TodayScreen.tsx'
import { WorkoutLogContext, type WorkoutLogState } from './tracker/workoutLogContext.ts'
import {
  addWorkout,
  loadWorkouts,
  removeWorkout,
  saveWorkouts,
  type WorkoutEntry,
} from './tracker/workouts.ts'
import { AppHeader } from './AppHeader.tsx'
import { ClarkChat } from './clark/ClarkChat.tsx'
import { loadMyWorkouts, saveMyWorkouts, type MyWorkouts } from './train/myWorkouts.ts'
import { loadProgram, saveProgram } from './train/programStorage.ts'
import type { Program } from './train/programs.ts'
import { loadSessions, saveSessions, type WorkoutSession } from './train/sessions.ts'
import { TrainScreen } from './train/TrainScreen.tsx'
import { TrendsScreen } from './trends/TrendsScreen.tsx'
import {
  currentTrendKg,
  loadWeightLog,
  logWeight,
  removeWeight,
  saveWeightLog,
  type WeightEntry,
} from './trends/weightLog.ts'
import { useCampusDate } from './useCampusDate.ts'
import type { Profile, Units } from './profile/profileTypes.ts'

function App() {
  const [screen, setScreen] = useState<ScreenId>('menu')
  const openInstallPrompt = useInstallPrompt()
  const updateReady = useAppUpdate()
  // The profile lives here so the menu can mark dishes that break its restrictions.
  const [profile, setProfile] = useState<Profile | null>(() => loadProfile())
  // Changing this rebuilds the profile form, so a restored backup fills it in.
  const [restoreCount, setRestoreCount] = useState(0)
  // Changing this rebuilds the screens, so data arriving from an account fills them in.
  const [accountDataVersion, setAccountDataVersion] = useState(0)

  const [usualHallId, setUsualHallId] = useState(() => loadUsualHallId())

  const [likesData, setLikesData] = useState<LikesData>(() => loadLikes())
  const [openedAt] = useState(() => new Date())
  const [checkedAt, setCheckedAt] = useState(() => new Date())
  const [rateNowIds, setRateNowIds] = useState<ReadonlySet<string>>(new Set())
  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>(() => loadFoodLog())
  const [workoutEntries, setWorkoutEntries] = useState<WorkoutEntry[]>(() => loadWorkouts())
  // The menu on the Menu tab, so Clark can answer food questions about it.
  const [menuShown, setMenuShown] = useState<HallDayMenu | null>(null)
  const [trainingPlan, setTrainingPlan] = useState<Program | null>(() => loadProgram())
  const [trainingSessions, setTrainingSessions] = useState<WorkoutSession[]>(() => loadSessions())
  const [myWorkouts, setMyWorkouts] = useState<MyWorkouts>(() => loadMyWorkouts())
  const [weightLog, setWeightLog] = useState<WeightEntry[]>(() => loadWeightLog())
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>(() => loadSavedFoods())
  // Units for weigh-ins before there is a profile to keep them in.
  const [unitsWithoutProfile, setUnitsWithoutProfile] = useState<Units>('imperial')
  // Changing this rebuilds the profile form, so a weight or setting changed elsewhere shows in it.
  const [profileChanges, setProfileChanges] = useState(0)
  const today = useCampusDate()

  // Phones keep a page open in the background. When it comes back on screen, look at
  // the clock again, so a meal logged 20 minutes ago is asked about without a reload.
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') setCheckedAt(new Date())
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // The menu on the Menu tab changed. Plates logged that day before they saved their
  // nutrients get them from it, so the Today tab can show them; nothing is saved when
  // there is nothing to fill.
  // Kept the same between renders, since the Menu reports again whenever it changes.
  const showMenu = useCallback((menu: HallDayMenu | null) => {
    setMenuShown(menu)
    if (menu === null) return
    setLikesData((current) => {
      const filled = fillMealNutrients(current, menu)
      if (filled !== current) saveLikes(filled)
      return filled
    })
  }, [])

  const accountData = useMemo<AccountData>(
    () => ({
      profile,
      usualHallId,
      likes: likesData,
      foodLog: foodEntries,
      workouts: workoutEntries,
      trainingPlan,
      trainingSessions,
      myWorkouts,
      weightLog,
      savedFoods,
    }),
    [
      profile,
      usualHallId,
      likesData,
      foodEntries,
      workoutEntries,
      trainingPlan,
      trainingSessions,
      myWorkouts,
      weightLog,
      savedFoods,
    ],
  )
  const account = useAccount(accountData, (replacement) => {
    setProfile(replacement.profile)
    setUsualHallId(replacement.usualHallId)
    setLikesData(replacement.likes)
    setFoodEntries(replacement.foodLog)
    setWorkoutEntries(replacement.workouts)
    setTrainingPlan(replacement.trainingPlan)
    setTrainingSessions(replacement.trainingSessions)
    setMyWorkouts(replacement.myWorkouts)
    setWeightLog(replacement.weightLog)
    setSavedFoods(replacement.savedFoods)
    setAccountDataVersion((previous) => previous + 1)
  })

  const likes = useMemo<LikesState>(() => {
    function change(update: (current: LikesData) => LikesData) {
      setLikesData((current) => {
        const updated = update(current)
        saveLikes(updated)
        return updated
      })
    }
    return {
      data: likesData,
      model: learnLikes(likesData.ratings, likesData.blocked, profile?.foodKinds),
      moment: { openedAt, checkedAt, rateNowIds },
      actions: {
        logMeal: (meal) => change((current) => logMeal(current, meal, new Date())),
        changeMeal: (mealId, meal) => change((current) => changeMeal(current, mealId, meal)),
        unlogMeal: (mealId) => change((current) => unlogMeal(current, mealId)),
        markLongLine: (mealId, stationName, long) =>
          change((current) => markLongLine(current, mealId, stationName, long)),
        rateMeal: (mealId, ratings) => change((current) => rateMeal(current, mealId, ratings)),
        skipMeal: (mealId) => change((current) => skipMeal(current, mealId)),
        rateDish: (dishName, rating, date) =>
          change((current) => rateDish(current, dishName, rating, date)),
        blockDish: (dishName) => change((current) => blockDish(current, dishName)),
        unblockDish: (dishName) => change((current) => unblockDish(current, dishName)),
        chooseTreat: (date, mealName, want) =>
          change((current) => chooseTreatFor(current, date, mealName, want)),
        rateNow: (mealId) => {
          setRateNowIds((current) => new Set([...current, mealId]))
          window.scrollTo({ top: 0, behavior: 'smooth' })
        },
      },
    }
  }, [likesData, profile?.foodKinds, openedAt, checkedAt, rateNowIds])

  const foodLog = useMemo<FoodLogState>(() => {
    function change(updated: FoodEntry[]) {
      setFoodEntries(updated)
      saveFoodLog(updated)
    }
    return {
      entries: foodEntries,
      add: (food) => {
        const updated = addFood(foodEntries, food, new Date())
        change(updated)
        return updated[updated.length - 1]
      },
      // Saved in one step: adding one at a time would each start from the same old list.
      addAll: (foods) => {
        const updated = addFoods(foodEntries, foods, new Date())
        change(updated)
        return updated.slice(foodEntries.length)
      },
      change: (id, food) => change(changeFood(foodEntries, id, food)),
      remove: (id) => change(removeFood(foodEntries, id)),
      removeAll: (ids) => change(foodEntries.filter((entry) => !ids.includes(entry.id))),
      saved: savedFoods,
      save: (food) => {
        const updated = saveFood(savedFoods, food, new Date())
        setSavedFoods(updated)
        return saveSavedFoods(updated)
      },
      unsave: (id) => {
        const updated = unsaveFood(savedFoods, id)
        setSavedFoods(updated)
        saveSavedFoods(updated)
      },
    }
  }, [foodEntries, savedFoods])

  const workoutLog = useMemo<WorkoutLogState>(() => {
    function change(updated: WorkoutEntry[]) {
      setWorkoutEntries(updated)
      saveWorkouts(updated)
    }
    return {
      entries: workoutEntries,
      add: (workout) => {
        const updated = addWorkout(workoutEntries, workout, new Date())
        change(updated)
        return updated[updated.length - 1]
      },
      remove: (id) => change(removeWorkout(workoutEntries, id)),
    }
  }, [workoutEntries])

  function handleChangeTrainingPlan(updated: Program | null) {
    setTrainingPlan(updated)
    saveProgram(updated)
  }

  function handleChangeSessions(updated: WorkoutSession[]) {
    setTrainingSessions(updated)
    saveSessions(updated)
  }

  function handleChangeMyWorkouts(updated: MyWorkouts): boolean {
    setMyWorkouts(updated)
    return saveMyWorkouts(updated)
  }

  function handleSave(updated: Profile): boolean {
    setProfile(updated)
    return saveProfile(updated)
  }

  /** Saves a profile changed outside its form, and rebuilds the form to show it. */
  function saveProfileFromElsewhere(updated: Profile): boolean {
    const saved = handleSave(updated)
    setProfileChanges((previous) => previous + 1)
    return saved
  }

  // The profile's weight follows the trend, so one salty morning doesn't move the targets.
  function handleChangeWeights(updated: WeightEntry[]) {
    setWeightLog(updated)
    saveWeightLog(updated)
    const trendKg = currentTrendKg(updated)
    if (profile !== null && trendKg !== null && Math.abs(trendKg - profile.weightKg) >= 0.05) {
      saveProfileFromElsewhere({ ...profile, weightKg: Math.round(trendKg * 100) / 100 })
    }
  }

  function handleChangeUnits(units: Units) {
    if (profile === null) setUnitsWithoutProfile(units)
    else if (units !== profile.units) saveProfileFromElsewhere({ ...profile, units })
  }

  function handleUseMaintenance(calories: number): boolean {
    if (profile === null) return false
    return saveProfileFromElsewhere({
      ...profile,
      ownMaintenance: { calories, source: 'weightTracking' },
    })
  }

  function handleClearProfile() {
    setProfile(null)
    clearProfile()
    // Rebuilds the profile form so its boxes empty too.
    setAccountDataVersion((previous) => previous + 1)
  }

  function handleChooseUsualHall(hallId: string) {
    setUsualHallId(hallId)
    saveUsualHallId(hallId)
  }

  function handleRestore({ profile: restored, usualHallId: hallId, blocked }: Backup): boolean {
    const saved = handleSave(restored)
    if (hallId !== null) handleChooseUsualHall(hallId)
    if (blocked.length > 0)
      setLikesData((current) => {
        const updated = { ...current, blocked: mergeBlocked(current.blocked, blocked) }
        saveLikes(updated)
        return updated
      })
    setRestoreCount((previous) => previous + 1)
    return saved
  }

  function openAccount() {
    setScreen('profile')
    window.scrollTo({ top: 0 })
  }

  const { view } = account
  const signedIn = view.kind === 'signedIn'
  const showApp = signedIn || view.kind === 'guest'
  if (!showApp) {
    return (
      <main>
        <AppHeader />
        <UpdateCard ready={updateReady} />
        <InstallCard onInstall={openInstallPrompt} />
        <AccountGate account={account} />
      </main>
    )
  }

  return (
    <LikesContext.Provider value={likes}>
      <FoodLogContext.Provider value={foodLog}>
        <WorkoutLogContext.Provider value={workoutLog}>
          <main>
            <AppHeader />
            <UpdateCard ready={updateReady} />
            <InstallCard onInstall={openInstallPrompt} />
            {view.kind === 'guest' && screen !== 'profile' && (
              <NotSyncingNote onOpenAccount={openAccount} />
            )}
            {/* Placed under the title so it can sit there on wide screens; phones pin it to the bottom. */}
            <TabBar current={screen} onChange={setScreen} />
            {/* Both screens stay on the page, so switching back keeps the chosen meal and the form. */}
            {/* Each screen slides in from its side of the tab bar when it is shown. */}
            <div className="screen screen-left" hidden={screen !== 'menu'}>
              <MenuScreen
                key={accountDataVersion}
                profile={profile}
                onOpenProfile={() => setScreen('profile')}
                onSaveProfile={handleSave}
                usualHallId={usualHallId}
                onChooseUsualHall={handleChooseUsualHall}
                onMenuShown={showMenu}
              />
            </div>
            <div className="screen screen-middle" hidden={screen !== 'today'}>
              <TodayScreen profile={profile} onOpenMenu={() => setScreen('menu')} />
            </div>
            <div className="screen screen-middle" hidden={screen !== 'train'}>
              <TrainScreen
                key={accountDataVersion}
                program={trainingPlan}
                sessions={trainingSessions}
                profile={profile}
                onChange={handleChangeTrainingPlan}
                onChangeSessions={handleChangeSessions}
                myWorkouts={myWorkouts}
                onChangeMyWorkouts={handleChangeMyWorkouts}
              />
            </div>
            <div className="screen screen-middle" hidden={screen !== 'trends'}>
              <TrendsScreen
                profile={profile}
                today={today}
                units={profile?.units ?? unitsWithoutProfile}
                weights={weightLog}
                onLogWeight={(date, kg, details) =>
                  handleChangeWeights(logWeight(weightLog, date, kg, details))
                }
                onRemoveWeight={(date) => handleChangeWeights(removeWeight(weightLog, date))}
                onChangeUnits={handleChangeUnits}
                onUseMaintenance={handleUseMaintenance}
              />
            </div>
            <div className="screen screen-right" hidden={screen !== 'profile'}>
              <AccountSection account={account} />
              <ProfileScreen
                key={`${restoreCount}-${accountDataVersion}-${profileChanges}`}
                signedIn={signedIn}
                justRestored={restoreCount > 0}
                savedProfile={profile}
                onSave={handleSave}
                usualHallId={usualHallId}
                onRestore={handleRestore}
              />
              <ClearProfileSection
                hasProfile={profile !== null}
                signedIn={signedIn}
                onClear={handleClearProfile}
                onSignOut={account.signOut}
              />
            </div>
            <ClarkChat
              profile={profile}
              program={trainingPlan}
              foodDay={{
                menu: menuShown,
                likesData,
                foods: foodEntries,
                workouts: workoutEntries,
              }}
            />
          </main>
        </WorkoutLogContext.Provider>
      </FoodLogContext.Provider>
    </LikesContext.Provider>
  )
}

export default App
