// Android browsers offer their own install window, but only while the app holds on to the
// event announcing it. iPhones have no such event, so they get written directions instead.

import { useEffect, useState } from 'react'

/** The browser's install offer, which has no type in TypeScript's standard list. */
type InstallOfferEvent = Event & { prompt: () => Promise<void> }

/** Returns a function that opens the browser's install window, once one is on offer. */
export function useInstallPrompt(): (() => void) | null {
  const [offer, setOffer] = useState<InstallOfferEvent | null>(null)

  useEffect(() => {
    function onOffer(event: Event) {
      event.preventDefault()
      setOffer(event as InstallOfferEvent)
    }
    function onInstalled() {
      setOffer(null)
    }
    window.addEventListener('beforeinstallprompt', onOffer)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (offer === null) return null
  return () => {
    void offer.prompt()
    setOffer(null)
  }
}
