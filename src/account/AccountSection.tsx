import { useState } from 'react'
import { supabase } from './supabaseClient.ts'
import type { Account } from './useAccount.ts'

/** Shows who is signed in on the Profile tab, or offers a guest the chance to sign in. */
export function AccountSection({ account }: { account: Account }) {
  const [signingOut, setSigningOut] = useState(false)
  // A copy of the app with no accounts service, such as a fresh clone.
  if (!supabase) return null

  if (account.view.kind !== 'signedIn') {
    return (
      <section className="backup-card" aria-labelledby="account-heading">
        <h2 id="account-heading">Account</h2>
        <p className="hint">
          You&apos;re using the app without an account, so your data is only on this device. Sign in
          to keep it on your phone and laptop.
        </p>
        <button type="button" onClick={() => void account.signIn()}>
          Sign in with Google
        </button>
        {account.signInError && (
          <p className="field-error" role="alert">
            {account.signInError}
          </p>
        )}
      </section>
    )
  }

  return (
    <section className="backup-card" aria-labelledby="account-heading">
      <h2 id="account-heading">Account</h2>
      <p>Signed in as {account.view.email}</p>
      {account.saveProblem ? (
        <p className="field-error" role="status">
          Your latest changes are on this device only. They will save when you are back online.
        </p>
      ) : (
        <p className="hint">Your profile, ratings, and food log are saved to your account.</p>
      )}
      <p className="hint">
        Workout photos stay only on this device, and signing out deletes them from it.
      </p>
      <button
        type="button"
        disabled={signingOut}
        onClick={() => {
          setSigningOut(true)
          void account.signOut().finally(() => setSigningOut(false))
        }}
      >
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </section>
  )
}
