import { useEffect, useRef, useState, type FormEvent } from 'react'
import { findBarcode } from '../foods/brandFoods.ts'
import { FoodAmountCard } from '../foods/FoodAmountCard.tsx'
import type { FoundFood } from '../foods/foundFood.ts'
import { useFoodDatabase } from '../foods/useFoodDatabase.ts'
import { cleanBarcode } from './barcode.ts'
import type { NewFood } from './foodLog.ts'

type ScanState =
  | { step: 'idle' }
  | { step: 'camera' }
  | { step: 'looking'; barcode: string }
  | { step: 'found'; food: FoundFood }
  | { step: 'notFound'; barcode: string }
  | { step: 'failed'; message: string }

type ScanBarcodeProps = {
  date: string
  onAdd: (food: NewFood) => void
  /** Opens the form for typing a label's numbers, for foods the database does not have. */
  onEnterByHand: () => void
}

/** Logs a packaged food from its barcode: scanned with the camera, or typed in. */
export function ScanBarcode({ date, onAdd, onEnterByHand }: ScanBarcodeProps) {
  const [state, setState] = useState<ScanState>({ step: 'idle' })
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState<string | null>(null)
  const { database, load } = useFoodDatabase()

  async function lookUp(barcode: string) {
    setState({ step: 'looking', barcode })
    try {
      const [food] = await Promise.all([findBarcode(barcode), load()])
      setState(food ? { step: 'found', food } : { step: 'notFound', barcode })
    } catch (error) {
      console.error('Could not look up the barcode', error)
      setState({
        step: 'failed',
        message: 'The food database could not be reached. Check your connection and try again.',
      })
    }
  }

  function handleTyped(event: FormEvent) {
    event.preventDefault()
    const barcode = cleanBarcode(typed)
    if (barcode === null) {
      setTypedError('A barcode is the 8 to 14 digits under the stripes.')
      return
    }
    setTypedError(null)
    setTyped('')
    void lookUp(barcode)
  }

  function add(food: NewFood) {
    onAdd(food)
    setState({ step: 'idle' })
  }

  return (
    <div className="scan-barcode">
      {state.step === 'camera' ? (
        <CameraScanner
          onFound={(barcode) => void lookUp(barcode)}
          onCancel={() => setState({ step: 'idle' })}
          onFailed={(message) => setState({ step: 'failed', message })}
        />
      ) : (
        <button
          type="button"
          className="primary-button scan-button"
          onClick={() => setState({ step: 'camera' })}
        >
          Scan a barcode
        </button>
      )}

      {state.step === 'looking' && <p role="status">Looking up {state.barcode}…</p>}
      {state.step === 'found' && (
        <FoodAmountCard
          key={state.food.id}
          food={state.food}
          database={database}
          date={date}
          submitLabel="Add food"
          onAdd={add}
          onBack={() => setState({ step: 'idle' })}
        />
      )}
      {state.step === 'notFound' && (
        <div className="notice" role="alert">
          <p>
            Barcode {state.barcode} isn't in the free food databases, or it has no calories listed.
            Enter the numbers from the label instead.
          </p>
          <button
            type="button"
            className="small-button"
            onClick={() => {
              setState({ step: 'idle' })
              onEnterByHand()
            }}
          >
            Enter the numbers
          </button>
        </div>
      )}
      {state.step === 'failed' && (
        <p className="field-error" role="alert">
          {state.message}
        </p>
      )}

      {state.step !== 'camera' && (
        <form className="typed-barcode" onSubmit={handleTyped} noValidate>
          <label className="field">
            <span className="field-label">No camera? Type the barcode number</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          <button type="submit" className="small-button">
            Look up
          </button>
          {typedError && (
            <p className="field-error" role="alert">
              {typedError}
            </p>
          )}
        </form>
      )}
    </div>
  )
}

type CameraScannerProps = {
  onFound: (barcode: string) => void
  onCancel: () => void
  onFailed: (message: string) => void
}

// The back camera on a phone, at full HD if it can: laptop cameras default to a low
// resolution that is too blurry for barcode lines.
const CAMERA: MediaStreamConstraints = {
  video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
}
// The barcodes on store packaging. Looking only for these makes reading faster.
const STORE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
const NATIVE_SCAN_INTERVAL_MS = 150

// The barcode reader built into some browsers (Chrome on Mac, Windows, and Android). It
// is not in TypeScript's list of browser features yet, so its shape is described here.
type NativeBarcodeDetector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type NativeBarcodeDetectorClass = {
  new (options: { formats: string[] }): NativeBarcodeDetector
  getSupportedFormats(): Promise<string[]>
}

/** The browser's own barcode reader, if it has one that reads store barcodes. */
async function nativeDetector(): Promise<NativeBarcodeDetector | null> {
  const Detector = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorClass })
    .BarcodeDetector
  if (Detector === undefined) return null
  const supported = await Detector.getSupportedFormats()
  const formats = STORE_FORMATS.filter((format) => supported.includes(format))
  return formats.length > 0 ? new Detector({ formats }) : null
}

/** Reads barcodes with the browser's own reader. Returns a function that stops the camera. */
async function scanNatively(
  detector: NativeBarcodeDetector,
  video: HTMLVideoElement,
  onFound: (barcode: string) => void,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia(CAMERA)
  let stopped = false
  const stop = () => {
    stopped = true
    for (const track of stream.getTracks()) track.stop()
  }
  video.srcObject = stream
  await video.play()
  async function scanFrame() {
    if (stopped) return
    try {
      const [code] = await detector.detect(video)
      if (code && !stopped) {
        stop()
        onFound(code.rawValue)
        return
      }
    } catch {
      // A frame that cannot be read yet, such as before the camera warms up. Try the next.
    }
    setTimeout(() => void scanFrame(), NATIVE_SCAN_INTERVAL_MS)
  }
  void scanFrame()
  return stop
}

/** Reads barcodes with the ZXing library, for browsers without their own reader. */
async function scanWithLibrary(
  video: HTMLVideoElement,
  onFound: (barcode: string) => void,
): Promise<() => void> {
  // The library is large, so it loads only when someone scans.
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ])
  const hints = new Map<number, unknown>([
    [
      DecodeHintType.POSSIBLE_FORMATS,
      [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
    ],
    // Looks harder at each frame: slower, but reads blurry or curved labels more often.
    [DecodeHintType.TRY_HARDER, true],
  ])
  const reader = new BrowserMultiFormatReader(hints)
  let found = false
  const controls = await reader.decodeFromConstraints(CAMERA, video, (result, _error, own) => {
    if (!result || found) return
    found = true
    own.stop()
    onFound(result.getText())
  })
  return () => controls.stop()
}

/** Shows the camera and reads the first store barcode it sees. */
function CameraScanner({ onFound, onCancel, onFailed }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  // The latest callbacks, so the camera is started only once.
  const callbacks = useRef({ onFound, onFailed })
  useEffect(() => {
    callbacks.current = { onFound, onFailed }
  })

  useEffect(() => {
    let cancelled = false
    let stopCamera = () => {}
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        callbacks.current.onFailed(
          "This browser can't use the camera here. Type the barcode number instead.",
        )
        return
      }
      const video = videoRef.current
      if (video === null) return
      const found = (barcode: string) => {
        if (!cancelled) callbacks.current.onFound(barcode)
      }
      const detector = await nativeDetector().catch(() => null)
      if (cancelled) return
      stopCamera = detector
        ? await scanNatively(detector, video, found)
        : await scanWithLibrary(video, found)
      if (cancelled) stopCamera()
    }
    start().catch((error: unknown) => {
      console.error('Could not start the camera', error)
      if (cancelled) return
      const denied = error instanceof DOMException && error.name === 'NotAllowedError'
      callbacks.current.onFailed(
        denied
          ? 'The camera is blocked for this app. Allow it in your browser settings, or type the barcode number.'
          : "The camera couldn't start. Type the barcode number instead.",
      )
    })
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [])

  return (
    <div className="camera-scanner">
      <video ref={videoRef} className="camera-view" muted playsInline aria-label="Camera" />
      <p className="hint">
        Hold the barcode flat and still, about a hand's length away, in good light. It reads on its
        own. Laptop cameras may need it a little farther back to focus.
      </p>
      <button type="button" className="small-button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  )
}
