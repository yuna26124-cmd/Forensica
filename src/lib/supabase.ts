import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Null means demo mode: no database is configured, so fictional data is used. */
export const supabase = url && key ? createClient(url, key) : null;
