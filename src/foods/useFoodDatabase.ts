import { useCallback, useState } from 'react'
import type { FoodDatabase } from './foodDatabase.ts'
import { loadFoodDatabase } from './foodDatabaseDownload.ts'

export type FoodDatabaseState = {
  database: FoodDatabase | null
  status: 'not asked' | 'loading' | 'ready' | 'failed'
  /** Starts the download, if it has not been done. Safe to call often. */
  load: () => Promise<FoodDatabase | null>
}

/** The food database, downloaded only once a screen asks for it. */
export function useFoodDatabase(): FoodDatabaseState {
  const [database, setDatabase] = useState<FoodDatabase | null>(null)
  const [status, setStatus] = useState<FoodDatabaseState['status']>('not asked')
  const load = useCallback(async () => {
    setStatus((current) => (current === 'ready' ? current : 'loading'))
    const loaded = await loadFoodDatabase()
    setDatabase(loaded)
    setStatus(loaded === null ? 'failed' : 'ready')
    return loaded
  }, [])
  return { database, status, load }
}
