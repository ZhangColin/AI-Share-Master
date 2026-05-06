import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://svyvdnhronmypyxraxry.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_9Ec8cz7J2bkyIPXNRPb7TA_c7geLbQg";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export type SupabaseClient = typeof supabase;
