import { supabase } from './supabaseClient.ts'

/** Reminds a guest that nothing leaves this device, and leads to the sign-in on Profile. */
export function NotSyncingNote({ onOpenAccount }: { onOpenAccount: () => void }) {
  // A copy of the app with no accounts service has nothing to sign in to.
  if (!supabase) return null
  return (
    <p className="not-syncing">
      Not syncing.{' '}
      <button type="button" className="link-button" onClick={onOpenAccount}>
        Sign in
      </button>
    </p>
  )
}
