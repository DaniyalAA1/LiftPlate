// Who is using the app, and keeping their data the same on every device they sign in on.
// Changes save to this browser at once and to the account a moment later; coming back to
// the app picks up whatever another device saved. The last device to save wins.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clearDeviceData,
  fingerprint,
  hasAnyData,
  loadDeviceData,
  mergeDeviceIntoAccount,
  NO_ACCOUNT_DATA,
  readAccountData,
  saveDeviceData,
  type AccountData,
} from './accountData.ts'
import { clearWorkoutPhotos } from '../train/workoutPhotos.ts'
import { supabase } from './supabaseClient.ts'

type Owner = { id: string; email: string }

/** What the app shows: the welcome screen, a sign-in step, or the app itself. */
export type AccountView =
  | { kind: 'checking' }
  | { kind: 'welcome' }
  | { kind: 'guest' }
  | { kind: 'connecting' }
  | { kind: 'connectFailed' }
  | { kind: 'confirmDevice'; device: AccountData; accountHasData: boolean }
  | { kind: 'signedIn'; email: string }

export type Account = {
  view: AccountView
  /** True if the latest changes have not reached the account yet. */
  saveProblem: boolean
  signInError: string | null
  signIn: () => Promise<void>
  continueAsGuest: () => void
  signOut: () => Promise<void>
  retryConnect: () => void
  /** Answers whether this device's data should move into the account. */
  answerDevice: (useDeviceData: boolean) => void
}

// Whose copy this browser holds, so it is never mixed into someone else's account.
const OWNER_KEY = 'account-owner-v1'
const GUEST_KEY = 'account-guest-v1'
// Set while a change has not reached the account, so reopening sends it instead of losing it.
const UNSAVED_KEY = 'account-unsaved-v1'
const SAVE_DELAY_MILLISECONDS = 800

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null
  } catch {
    return false
  }
}

function writeFlag(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Without storage the flag lasts only until the page closes.
  }
}

function readOwner(): Owner | null {
  try {
    const saved = localStorage.getItem(OWNER_KEY)
    return saved === null ? null : (JSON.parse(saved) as Owner)
  } catch {
    return null
  }
}

function firstView(): AccountView {
  if (!supabase) return { kind: 'guest' }
  const owner = readOwner()
  if (owner) return { kind: 'signedIn', email: owner.email }
  if (new URLSearchParams(window.location.search).has('code')) return { kind: 'checking' }
  return { kind: readFlag(GUEST_KEY) ? 'guest' : 'checking' }
}

/** The reason in the address after Google sends the student back without signing in. */
function takeSignInErrorFromAddress(): string | null {
  const address = new URL(window.location.href)
  if (!address.searchParams.has('error')) return null
  address.searchParams.delete('error')
  address.searchParams.delete('error_code')
  address.searchParams.delete('error_description')
  window.history.replaceState(null, '', address)
  return 'Google sign-in did not finish. Try again, or continue without an account.'
}

async function fetchAccountData(userId: string): Promise<AccountData | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('user_data')
    .select('data')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data ? readAccountData(data.data) : null
}

export function useAccount(data: AccountData, onReplaceData: (data: AccountData) => void): Account {
  const [view, setView] = useState<AccountView>(firstView)
  const [userId, setUserId] = useState<string | null>(null)
  const [saveProblem, setSaveProblem] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [signInError, setSignInError] = useState(takeSignInErrorFromAddress)
  const [connectAttempt, setConnectAttempt] = useState(0)

  const currentData = useRef(data)
  // What the account is known to hold. A returning student's copy counts as the starting
  // point, so a change made offline, before the session returns, is still noticed.
  const [openingPrint] = useState(() => (readOwner() ? fingerprint(data) : null))
  const lastSynced = useRef(openingPrint)
  const accountCopy = useRef<AccountData | null>(null)
  const replaceData = useRef(onReplaceData)
  const email = useRef('')

  useEffect(() => {
    currentData.current = data
    replaceData.current = onReplaceData
  })

  const replaceEverywhere = useCallback((replacement: AccountData) => {
    saveDeviceData(replacement)
    currentData.current = replacement
    replaceData.current(replacement)
  }, [])

  const upload = useCallback(async () => {
    if (!supabase || userId === null) return
    const snapshot = currentData.current
    const snapshotPrint = fingerprint(snapshot)
    if (snapshotPrint === lastSynced.current) return
    const { error } = await supabase.from('user_data').upsert({
      user_id: userId,
      data: snapshot,
      updated_at: new Date().toISOString(),
    })
    if (error) {
      setSaveProblem(true)
      return
    }
    lastSynced.current = snapshotPrint
    setSaveProblem(false)
    if (fingerprint(currentData.current) === snapshotPrint) writeFlag(UNSAVED_KEY, null)
  }, [userId])

  /** Sends unsaved changes if there are any; otherwise picks up what another device saved. */
  const refresh = useCallback(async () => {
    if (userId === null) return
    if (readFlag(UNSAVED_KEY)) {
      await upload()
      return
    }
    try {
      const remote = await fetchAccountData(userId)
      if (readFlag(UNSAVED_KEY)) return
      if (remote === null) {
        // Nothing stored yet, so what this device holds becomes the record.
        lastSynced.current = fingerprint(NO_ACCOUNT_DATA)
        await upload()
        return
      }
      const remotePrint = fingerprint(remote)
      if (remotePrint !== fingerprint(currentData.current)) replaceEverywhere(remote)
      lastSynced.current = remotePrint
      setSaveProblem(false)
    } catch {
      // Offline, probably. This device's copy still works; the next return tries again.
    }
  }, [userId, upload, replaceEverywhere])

  /** Makes this browser's copy the signed-in student's, and starts saving changes. */
  const adopt = useCallback(
    (id: string, signedInEmail: string, adopted: AccountData, syncedPrint: string) => {
      writeFlag(OWNER_KEY, JSON.stringify({ id, email: signedInEmail }))
      writeFlag(GUEST_KEY, null)
      lastSynced.current = syncedPrint
      replaceEverywhere(adopted)
      setSyncing(true)
      setView({ kind: 'signedIn', email: signedInEmail })
    },
    [replaceEverywhere],
  )

  // Follow sign-in and sign-out. The library forbids calling it from inside this listener,
  // so the listener only records who is signed in.
  useEffect(() => {
    if (!supabase) return
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        email.current = session.user.email ?? ''
        setUserId(session.user.id)
        return
      }
      setUserId(null)
      if (event === 'SIGNED_OUT') {
        // Leave nothing of the student's in this browser.
        if (readOwner()) {
          replaceEverywhere(NO_ACCOUNT_DATA)
          clearDeviceData()
          void clearWorkoutPhotos()
        }
        writeFlag(OWNER_KEY, null)
        writeFlag(UNSAVED_KEY, null)
        lastSynced.current = null
        setSyncing(false)
        setSaveProblem(false)
        setView({ kind: 'welcome' })
        return
      }
      // No session when opening. A student with a saved copy is probably just offline, so
      // keep it: the session returns by itself, and only a real sign-out clears the copy.
      if (!readOwner()) setView({ kind: readFlag(GUEST_KEY) ? 'guest' : 'welcome' })
    })
    return () => listener.subscription.unsubscribe()
  }, [replaceEverywhere])

  // Connect whoever signed in to their record.
  useEffect(() => {
    if (userId === null) return
    const id = userId
    let cancelled = false
    async function connect() {
      const owner = readOwner()
      if (owner?.id === id) {
        setView({ kind: 'signedIn', email: email.current })
        setSyncing(true)
        return
      }
      setView({ kind: 'connecting' })
      if (owner) {
        replaceEverywhere(NO_ACCOUNT_DATA)
        void clearWorkoutPhotos()
        writeFlag(OWNER_KEY, null)
      }
      try {
        const remote = await fetchAccountData(id)
        if (cancelled) return
        accountCopy.current = remote
        const device = loadDeviceData()
        if (hasAnyData(device)) {
          setView({
            kind: 'confirmDevice',
            device,
            accountHasData: remote !== null && hasAnyData(remote),
          })
          return
        }
        const adopted = remote ?? NO_ACCOUNT_DATA
        adopt(id, email.current, adopted, fingerprint(adopted))
      } catch {
        if (!cancelled) setView({ kind: 'connectFailed' })
      }
    }
    void connect()
    return () => {
      cancelled = true
    }
  }, [userId, connectAttempt, adopt, replaceEverywhere])

  // Save changes to the account shortly after they happen.
  useEffect(() => {
    if (lastSynced.current === null || fingerprint(data) === lastSynced.current) return
    writeFlag(UNSAVED_KEY, '1')
    const timer = setTimeout(() => void upload(), SAVE_DELAY_MILLISECONDS)
    return () => clearTimeout(timer)
  }, [data, upload])

  // Send changes before the app leaves the screen, and catch up when it comes back.
  useEffect(() => {
    if (!syncing) return
    // False positive: refresh only sets state after waiting on the network, not during this effect.
    // oxlint-disable-next-line react/set-state-in-effect
    void refresh()
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') void upload()
      else void refresh()
    }
    function onOnline() {
      void refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', onOnline)
    }
  }, [syncing, refresh, upload])

  return {
    view,
    saveProblem,
    signInError,
    signIn: async () => {
      if (!supabase) return
      setSignInError(null)
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      if (error) setSignInError('Could not reach Google. Check your connection and try again.')
    },
    continueAsGuest: () => {
      writeFlag(GUEST_KEY, '1')
      setSignInError(null)
      setView({ kind: 'guest' })
    },
    signOut: async () => {
      if (!supabase) return
      await upload()
      await supabase.auth.signOut({ scope: 'local' })
    },
    retryConnect: () => setConnectAttempt((attempt) => attempt + 1),
    answerDevice: (useDeviceData) => {
      if (view.kind !== 'confirmDevice' || userId === null) return
      const account = accountCopy.current ?? NO_ACCOUNT_DATA
      const adopted = useDeviceData ? mergeDeviceIntoAccount(view.device, account) : account
      adopt(userId, email.current, adopted, fingerprint(account))
    },
  }
}
