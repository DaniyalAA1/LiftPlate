import { useState } from 'react'
import { useLikes } from '../likes/likesContext.ts'
import { backupFromCode, backupToCode, type Backup } from './profileBackup.ts'
import type { Profile } from './profileTypes.ts'

type Status =
  { kind: 'idle' } | { kind: 'copied' } | { kind: 'shown' } | { kind: 'error'; message: string }

type BackupSectionProps = {
  savedProfile: Profile | null
  usualHallId: string | null
  signedIn: boolean
  /** Saves the restored profile, hall, and list. Returns false if the browser refused. */
  onRestore: (backup: Backup) => boolean
}

/**
 * Lets the student copy their profile, usual hall, and never-suggest list as a code, and paste
 * a code to restore them.
 */
export function BackupSection({
  savedProfile,
  usualHallId,
  signedIn,
  onRestore,
}: BackupSectionProps) {
  const { blocked } = useLikes().data
  const [pastedCode, setPastedCode] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const backupCode = savedProfile
    ? backupToCode({ profile: savedProfile, usualHallId, blocked })
    : null

  async function copyCode() {
    if (!backupCode) return
    try {
      await navigator.clipboard.writeText(backupCode)
      setStatus({ kind: 'copied' })
    } catch {
      // Some browsers block copying; show the code so it can be copied by hand.
      setStatus({ kind: 'shown' })
    }
  }

  function restore() {
    const backup = backupFromCode(pastedCode)
    if (!backup) {
      setStatus({
        kind: 'error',
        message: 'That code could not be read. Copy the whole code and try again.',
      })
      return
    }
    if (!onRestore(backup)) {
      setStatus({ kind: 'error', message: 'This browser would not save the profile.' })
      return
    }
    // The restored profile rebuilds this screen, which confirms the restore at the top.
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <section className="backup-card" aria-labelledby="backup-heading">
      <h2 id="backup-heading">Back up or restore</h2>
      <p className="hint">
        {signedIn
          ? 'Your profile is saved to your account. A backup code is an extra copy you can keep, with your usual hall and never-suggest list.'
          : 'Your profile is saved only on this device. Keep the backup code somewhere safe, like your notes app, to restore it, your usual hall, and your never-suggest list on a new phone or after clearing your browser.'}
      </p>

      {backupCode ? (
        <button type="button" onClick={copyCode}>
          Copy backup code
        </button>
      ) : (
        <p className="hint">Save your profile first to get a backup code.</p>
      )}
      {status.kind === 'copied' && (
        <p className="save-confirmation" role="status">
          Backup code copied.
        </p>
      )}
      {status.kind === 'shown' && backupCode && (
        <textarea
          className="backup-code"
          aria-label="Your backup code"
          readOnly
          rows={4}
          value={backupCode}
          onFocus={(event) => event.target.select()}
        />
      )}

      <label className="field">
        <span className="field-label">Restore from a code</span>
        <textarea
          aria-label="Backup code to restore"
          rows={3}
          value={pastedCode}
          placeholder="Paste a backup code here"
          onChange={(event) => {
            setPastedCode(event.target.value)
            setStatus({ kind: 'idle' })
          }}
        />
      </label>
      <button type="button" onClick={restore} disabled={pastedCode.trim() === ''}>
        Restore profile
      </button>
      {status.kind === 'error' && (
        <p className="field-error" role="alert">
          {status.message}
        </p>
      )}
    </section>
  )
}
