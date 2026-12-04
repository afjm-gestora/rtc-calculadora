import { createClient } from "@supabase/supabase-js";

// Cliente do Supabase para uso no servidor (API routes).
// Usa a service_role quando disponível (ignora RLS); senão, cai na anon.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export function supabaseServer() {
  return createClient(url, key, { auth: { persistSession: false } });
}
