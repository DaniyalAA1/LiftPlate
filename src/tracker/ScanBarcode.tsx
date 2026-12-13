import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  cleanBarcode,
  lookUpBarcode,
  scaleNutrients,
  scannedFoodEntry,
  type Nutrients,
  type ScannedFood,
} from './barcode.ts'
import type { NewFood } from './foodLog.ts'

type ScanState =
  | { step: 'idle' }
  | { step: 'camera' }
  | { step: 'looking'; barcode: string }
  | { step: 'found'; food: ScannedFood }
  | { step: 'notFound'; barcode: string }
  | { step: 'failed'; message: string }

const SERVING_CHOICES = [0.5, 1, 1.5, 2, 3]
const MAX_GRAMS_EATEN = 2000
const formatNumber = (amount: number) => Math.round(amount).toLocaleString('en-US')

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

  async function lookUp(barcode: string) {
    setState({ step: 'looking', barcode })
    try {
      const result = await lookUpBarcode(barcode)
      setState(
        result.status === 'found'
          ? { step: 'found', food: result.food }
          : { step: 'notFound', barcode: result.barcode },
      )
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
        <FoundFood
          key={state.food.barcode}
          food={state.food}
          date={date}
          onAdd={add}
          onCancel={() => setState({ step: 'idle' })}
        />
      )}
      {state.step === 'notFound' && (
        <div className="notice" role="alert">
          <p>
            Barcode {state.barcode} isn't in the free food database, or it has no calories listed.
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

function describeNutrients(nutrients: Nutrients): string {
  const parts = [`${formatNumber(Math.round(nutrients.calories))} cal`]
  const grams = (amount: number | null, label: string) => {
    if (amount !== null) parts.push(`${Math.round(amount)} g ${label}`)
  }
  grams(nutrients.proteinGrams, 'protein')
  grams(nutrients.carbGrams, 'carbs')
  grams(nutrients.fatGrams, 'fat')
  return parts.join(' · ')
}

type FoundFoodProps = {
  food: ScannedFood
  date: string
  onAdd: (food: NewFood) => void
  onCancel: () => void
}

/** A scanned food: how much was eaten, its numbers, and a button to add it. */
function FoundFood({ food, date, onAdd, onCancel }: FoundFoodProps) {
  const [servings, setServings] = useState(1)
  const [grams, setGrams] = useState('100')

  let eaten: Nutrients | null = null
  let amountError: string | null = null
  if (food.perServing !== null) {
    eaten = scaleNutrients(food.perServing, servings)
  } else if (food.per100Grams !== null) {
    const amount = Number(grams)
    if (Number.isFinite(amount) && amount > 0 && amount <= MAX_GRAMS_EATEN) {
      eaten = scaleNutrients(food.per100Grams, amount / 100)
    } else {
      amountError = `Enter grams from 1 to ${formatNumber(MAX_GRAMS_EATEN)}.`
    }
  }
  const entry = eaten && scannedFoodEntry(food.name, eaten, date)
  if (eaten && !entry) amountError = 'That amount is outside what the log accepts.'

  return (
    <section className="found-food" aria-label="Scanned food">
      <p className="found-food-name">{food.name}</p>
      {food.perServing !== null ? (
        <label className="field">
          <span className="field-label">
            How many servings?{food.servingLabel && ` One is ${food.servingLabel}.`}
          </span>
          <select value={servings} onChange={(event) => setServings(Number(event.target.value))}>
            {SERVING_CHOICES.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="field">
          <span className="field-label">How many grams? The label gives numbers per 100 g.</span>
          <input
            type="number"
            inputMode="numeric"
            value={grams}
            onChange={(event) => setGrams(event.target.value)}
          />
        </label>
      )}
      {eaten && <p className="found-food-numbers">{describeNutrients(eaten)}</p>}
      {amountError && (
        <p className="field-error" role="alert">
          {amountError}
        </p>
      )}
      <p className="field-hint">From Open Food Facts, a free database anyone can edit.</p>
      <div className="found-food-actions">
        <button
          type="button"
          className="primary-button"
          disabled={!entry}
          onClick={() => entry && onAdd(entry)}
        >
          Add {food.name}
        </button>
        <button type="button" className="small-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </section>
  )
}
