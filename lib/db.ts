import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import type {
  BudgetItem,
  ChecklistItem,
  Guest,
  RundownItem,
  SavingEntry,
  SavingSource,
  Settings,
  Vendor,
  VendorPayment,
} from "./types";

let client: SupabaseClient | null = null;

// Server-only client using service_role key; callers MUST verify PIN session first.
export function getDb(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export const getSettings = cache(async (): Promise<Settings> => {
  const { data, error } = await getDb().from("settings").select("*").eq("id", 1).single();
  if (error || !data) throw new Error(error?.message ?? "Settings missing");
  return data as Settings;
});

export async function getBudgetItems(): Promise<BudgetItem[]> {
  const { data, error } = await getDb()
    .from("budget_items")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as BudgetItem[];
}

export async function getVendorPayments(): Promise<VendorPayment[]> {
  const { data, error } = await getDb()
    .from("vendor_payments")
    .select("*")
    .order("deadline", { ascending: true, nullsFirst: false })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as VendorPayment[];
}

export async function getGuests(): Promise<Guest[]> {
  const { data, error } = await getDb()
    .from("guests")
    .select("*")
    .order("id", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Guest[];
}

export async function getChecklist(): Promise<ChecklistItem[]> {
  const { data, error } = await getDb()
    .from("checklist_items")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as ChecklistItem[];
}

export async function getSavingData(): Promise<{ sources: SavingSource[]; entries: SavingEntry[] }> {
  const db = getDb();
  const [sRes, eRes] = await Promise.all([
    db.from("saving_sources").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
    db.from("saving_entries").select("*").order("month_index", { ascending: true }),
  ]);
  if (sRes.error) throw new Error(sRes.error.message);
  if (eRes.error) throw new Error(eRes.error.message);
  return {
    sources: (sRes.data ?? []) as SavingSource[],
    entries: (eRes.data ?? []) as SavingEntry[],
  };
}

export async function getRundown(): Promise<RundownItem[]> {
  const { data, error } = await getDb()
    .from("rundown_items")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as RundownItem[];
}

export async function getVendors(): Promise<Vendor[]> {
  const { data, error } = await getDb()
    .from("vendors")
    .select("*")
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Vendor[];
}
