import { useState } from 'react'

const DISMISSED_KEY = 'install-card-dismissed-v1'

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null
  } catch {
    return false
  }
}

/** True when the app was opened from the home screen rather than in a browser. */
function isInstalled(): boolean {
  const iosHomeScreen = (navigator as Navigator & { standalone?: boolean }).standalone === true
  const displayMode =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  return iosHomeScreen || displayMode
}

function isIos(): boolean {
  // iPads on current systems describe themselves as Macs, but Macs have no touch screen.
  const ipadAsMac = navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || ipadAsMac
}

type InstallCardProps = {
  /** Opens the browser's install window, where the browser offers one. */
  onInstall: (() => void) | null
}

/** Tells people in a browser how to put the app on their home screen. */
export function InstallCard({ onInstall }: InstallCardProps) {
  const [dismissed, setDismissed] = useState(wasDismissed)
  const ios = isIos()
  if (dismissed || isInstalled() || (!ios && onInstall === null)) return null

  function dismiss() {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Without storage the card simply returns next time.
    }
  }

  return (
    <aside className="install-card" aria-label="Install the app">
      <p>
        <strong>Add LiftPlate to your home screen</strong>
      </p>
      {onInstall === null ? (
        <p>
          Tap the Share button (it may be under •••), then Add to Home Screen. Do this before you
          sign in, because an iPhone keeps the installed app separate from Safari.
        </p>
      ) : (
        <p>It opens full screen from its own icon, like any other app.</p>
      )}
      <div className="install-card-actions">
        {onInstall !== null && (
          <button type="button" className="primary-button" onClick={onInstall}>
            Install
          </button>
        )}
        <button type="button" className="account-guest-button" onClick={dismiss}>
          Not now
        </button>
      </div>
    </aside>
  )
}
