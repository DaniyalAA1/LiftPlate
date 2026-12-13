// Photos the student takes after a workout. They stay on this device, in the browser's
// database (IndexedDB), since the storage the rest of the app uses is too small for
// photos. They are never uploaded. Each is kept under its workout's id.

const DATABASE = 'workout-photos'
const STORE = 'photos'
const LONGEST_SIDE = 1200
const JPEG_QUALITY = 0.8

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open photo storage'))
  })
}

async function withPhotoStore<Result>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest<Result>,
): Promise<Result> {
  const database = await openDatabase()
  try {
    return await new Promise<Result>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode)
      const request = act(transaction.objectStore(STORE))
      // Wait for the whole transaction, as a full disk can refuse it after the request.
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Photo storage stopped'))
    })
  } finally {
    database.close()
  }
}

/** The workout's photo as an image address, or null when it has none. */
export async function loadWorkoutPhoto(sessionId: string): Promise<string | null> {
  const photo: unknown = await withPhotoStore('readonly', (store) => store.get(sessionId))
  return typeof photo === 'string' ? photo : null
}

export async function saveWorkoutPhoto(sessionId: string, photo: string): Promise<void> {
  await withPhotoStore('readwrite', (store) => store.put(photo, sessionId))
}

export async function deleteWorkoutPhoto(sessionId: string): Promise<void> {
  await withPhotoStore('readwrite', (store) => store.delete(sessionId))
}

/** Deletes every photo, when the student signs out, so none is left for the next person. */
export async function clearWorkoutPhotos(): Promise<void> {
  try {
    await withPhotoStore('readwrite', (store) => store.clear())
  } catch {
    // The browser has no photo storage, so there is nothing to clear.
  }
}

/** A smaller JPEG copy of a photo. Redrawing it also drops details such as its location. */
export async function shrinkPhoto(file: File): Promise<string> {
  const address = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = address
    await image.decode()
    const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot resize photos')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  } finally {
    URL.revokeObjectURL(address)
  }
}
