import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://whoxpypayyotegeucidx.supabase.co';

export const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_hAIjS9wawkm6qwFw7oc0nQ_9gACfVtA';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
