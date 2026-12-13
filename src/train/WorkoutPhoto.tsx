import { useEffect, useState } from 'react'
import {
  deleteWorkoutPhoto,
  loadWorkoutPhoto,
  saveWorkoutPhoto,
  shrinkPhoto,
} from './workoutPhotos.ts'

type WorkoutPhotoProps = { sessionId: string; workoutName: string }

/** A finished workout's photo, or buttons to take or choose one. */
export function WorkoutPhoto({ sessionId, workoutName }: WorkoutPhotoProps) {
  const [photo, setPhoto] = useState<string | null>(null)
  const [working, setWorking] = useState<'loading' | 'saving' | null>('loading')
  const [error, setError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadWorkoutPhoto(sessionId)
      .then((saved) => {
        if (!cancelled) setPhoto(saved)
      })
      .catch(() => {
        if (!cancelled) setError('This browser could not open your workout photos.')
      })
      .finally(() => {
        if (!cancelled) setWorking(null)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  async function add(file: File) {
    setWorking('saving')
    setError(null)
    let smaller: string
    try {
      smaller = await shrinkPhoto(file)
    } catch {
      setError('That file could not be opened as a photo. Try a different one.')
      setWorking(null)
      return
    }
    try {
      await saveWorkoutPhoto(sessionId, smaller)
      setPhoto(smaller)
    } catch {
      setError('The photo could not be saved. This device may be out of space.')
    }
    setWorking(null)
  }

  async function remove() {
    setError(null)
    try {
      await deleteWorkoutPhoto(sessionId)
      setPhoto(null)
      setConfirmingDelete(false)
    } catch {
      setError('The photo could not be deleted. Try again.')
    }
  }

  return (
    <div className="workout-photo">
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {working && (
        <p className="hint" role="status">
          {working === 'saving' ? 'Saving your photo…' : 'Checking for a photo…'}
        </p>
      )}
      {photo && (
        <>
          <img src={photo} alt={`From ${workoutName}`} />
          {confirmingDelete ? (
            <div className="button-row" role="alert">
              <span>Delete this photo for good?</span>
              <button type="button" className="small-button" onClick={() => void remove()}>
                Yes, delete it
              </button>
              <button
                type="button"
                className="small-button"
                onClick={() => setConfirmingDelete(false)}
              >
                Keep it
              </button>
            </div>
          ) : (
            <button type="button" className="link-button" onClick={() => setConfirmingDelete(true)}>
              Delete photo
            </button>
          )}
        </>
      )}
      {!photo && working === null && (
        <>
          <div className="button-row">
            <PhotoButton label="📷 Take a photo" useCamera onPick={(file) => void add(file)} />
            <PhotoButton label="Choose a photo" onPick={(file) => void add(file)} />
          </div>
          <p className="hint">
            Photos stay only on this device. They are never uploaded, and signing out deletes them.
          </p>
        </>
      )}
    </div>
  )
}

function PhotoButton({
  label,
  useCamera = false,
  onPick,
}: {
  label: string
  useCamera?: boolean
  onPick: (file: File) => void
}) {
  return (
    <label className="photo-button">
      {label}
      <input
        type="file"
        className="visually-hidden"
        accept="image/*"
        // Phones open the camera; laptops ignore this and show the file chooser.
        capture={useCamera ? 'environment' : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Cleared so choosing the same file again still counts as a change.
          event.target.value = ''
          if (file) onPick(file)
        }}
      />
    </label>
  )
}
