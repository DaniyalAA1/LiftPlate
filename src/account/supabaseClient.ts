// The connection to Supabase, which handles Google sign-in and stores each student's record.
// Both values are safe in the app: the key is public, and the rules in supabase/schema.sql
// keep each record private. Without them, as in a fresh clone, the app runs with no accounts.

import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase =
  url && publishableKey ? createClient(url, publishableKey, { auth: { flowType: 'pkce' } }) : null
