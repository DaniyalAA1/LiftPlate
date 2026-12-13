import type { AccountData } from './accountData.ts'
import type { Account } from './useAccount.ts'
import { Buddy } from '../fun/Buddy.tsx'

function GoogleButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="primary-button" onClick={onClick}>
      Sign in with Google
    </button>
  )
}

function deviceSummary({ profile, likes, foodLog }: AccountData): string {
  const parts = [
    profile ? `a profile (age ${profile.age})` : null,
    likes.ratings.length > 0 ? `${likes.ratings.length} dish ratings` : null,
    foodLog.length > 0 ? `${foodLog.length} logged foods` : null,
  ].filter((part) => part !== null)
  return parts.length > 0 ? parts.join(', ') : 'a usual dining hall'
}

/** The screens shown instead of the app until it knows who is using it. */
export function AccountGate({ account }: { account: Account }) {
  const { view } = account

  if (view.kind === 'welcome') {
    return (
      <section className="account-card">
        <Buddy kind="donut" />
        <h2>Welcome</h2>
        <p>
          Get a plate picked for you at each meal, from today&apos;s menu and your own goals. Sign
          in to stay signed in and see the same plan on your phone and laptop.
        </p>
        <GoogleButton onClick={() => void account.signIn()} />
        <button type="button" className="account-guest-button" onClick={account.continueAsGuest}>
          Continue without an account
        </button>
        {account.signInError && (
          <p className="field-error" role="alert">
            {account.signInError}
          </p>
        )}
        <p className="hint">
          With an account, your profile, including any health details, is stored on a server so it
          can follow you. Without one, it stays on this device.
        </p>
      </section>
    )
  }

  if (view.kind === 'connectFailed') {
    return (
      <section className="account-card">
        <h2>Could not open your account</h2>
        <p className="field-error" role="alert">
          Check your connection and try again.
        </p>
        <button type="button" className="primary-button" onClick={account.retryConnect}>
          Try again
        </button>
      </section>
    )
  }

  if (view.kind === 'confirmDevice') {
    return (
      <section className="account-card">
        <h2>Use what&apos;s on this device?</h2>
        <p>This browser has {deviceSummary(view.device)} saved.</p>
        <p className="hint">
          {view.accountHasData
            ? 'If it is yours, its profile replaces the one in your account, and its ratings and food are added. If it is not, it is removed from this browser.'
            : 'If it is yours, it moves into your account. If it is not, it is removed from this browser and you start fresh.'}
        </p>
        <button type="button" className="primary-button" onClick={() => account.answerDevice(true)}>
          Yes, it&apos;s mine
        </button>
        <button
          type="button"
          className="account-guest-button"
          onClick={() => account.answerDevice(false)}
        >
          {view.accountHasData ? 'No, use my account' : 'No, start fresh'}
        </button>
      </section>
    )
  }

  return (
    <p className="account-loading" role="status">
      {view.kind === 'connecting' ? 'Opening your account…' : 'Loading…'}
    </p>
  )
}
