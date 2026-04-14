import { createClient as createSupabaseClient, SupabaseClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://fldjbinwwkixftqvcimr.supabase.co'
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZsZGpiaW53d2tpeGZ0cXZjaW1yIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1NDI2NzQsImV4cCI6MjA5MTExODY3NH0.-TVz_8EzSTySmplirnPcgvOjWLwMwTQXedEVUQA7V9Y'

// Singleton — one shared client per browser session, no multiple instances
let _client: SupabaseClient | null = null

export const createClient = (): SupabaseClient => {
  if (!_client) {
    _client = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || SUPABASE_ANON_KEY
    )
  }
  return _client
}
