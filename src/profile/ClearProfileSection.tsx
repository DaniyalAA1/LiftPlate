import { useState } from 'react'

type ClearProfileSectionProps = {
  hasProfile: boolean
  signedIn: boolean
  /** Empties the profile on this device. Used without an account. */
  onClear: () => void
  /** Signs out, which empties this device while the account keeps everything. */
  onSignOut: () => Promise<void>
}

type Step = 'idle' | 'confirming' | 'working' | 'cleared'

/**
 * Starts the profile from scratch, such as to let a friend try the app. A signed-in student
 * is signed out instead, so their account keeps the real profile for when they sign back in.
 */
export function ClearProfileSection({
  hasProfile,
  signedIn,
  onClear,
  onSignOut,
}: ClearProfileSectionProps) {
  const [step, setStep] = useState<Step>('idle')

  if (step === 'cleared') {
    return (
      <section className="backup-card" aria-labelledby="clear-profile-heading">
        <h2 id="clear-profile-heading">Clear profile</h2>
        <p className="save-confirmation" role="status">
          Profile cleared. Fill in the form above to start again.
        </p>
      </section>
    )
  }
  if (!hasProfile) return null

  function confirm() {
    if (!signedIn) {
      onClear()
      setStep('cleared')
      return
    }
    setStep('working')
    void onSignOut().finally(() => setStep('idle'))
  }

  return (
    <section className="backup-card" aria-labelledby="clear-profile-heading">
      <h2 id="clear-profile-heading">Clear profile</h2>
      <p className="hint">
        {signedIn
          ? 'To let someone try the app from scratch, this signs you out and empties this device. Everything stays saved in your account: sign back in to get it back.'
          : 'Empties every answer above so the profile starts from scratch, for example to let a friend try the app. Your food log, usual hall, and workouts stay. Copy your backup code first if you want to restore it later.'}
      </p>
      {step === 'idle' ? (
        <button type="button" onClick={() => setStep('confirming')}>
          Clear profile
        </button>
      ) : (
        <>
          <p role="alert">
            {signedIn ? 'Sign out and start fresh?' : 'Clear your profile? This cannot be undone.'}
          </p>
          <div className="button-row">
            <button type="button" disabled={step === 'working'} onClick={confirm}>
              {step === 'working'
                ? 'Signing out…'
                : signedIn
                  ? 'Yes, sign out and clear'
                  : 'Yes, clear it'}
            </button>
            <button type="button" disabled={step === 'working'} onClick={() => setStep('idle')}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  )
}
