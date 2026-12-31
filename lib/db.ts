import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { DEFAULT_PHASES, DEFAULT_RUNDOWN_TABS } from "./calc";
import type {
  BudgetCategoryRecord,
  BudgetItem,
  BudgetPhaseRecord,
  ChecklistItem,
  Guest,
  InvitationConfig,
  NoteItem,
  NoteSectionRecord,
  PaymentHistoryRecord,
  RundownItem,
  RundownTabRecord,
  SavingEntry,
  SavingSource,
  Settings,
  Vendor,
  VendorPayment,
  WishRecord,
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

export async function getBudgetPhases(): Promise<BudgetPhaseRecord[]> {
  const { data, error } = await getDb()
    .from("budget_phases")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return DEFAULT_PHASES;
    throw new Error(error.message);
  }
  return (data && data.length > 0 ? data : DEFAULT_PHASES) as BudgetPhaseRecord[];
}

export async function getBudgetCategories(): Promise<BudgetCategoryRecord[]> {
  const { data, error } = await getDb()
    .from("budget_categories")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []) as BudgetCategoryRecord[];
}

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

export async function getPaymentHistory(): Promise<PaymentHistoryRecord[]> {
  const { data, error } = await getDb()
    .from("payment_history")
    .select("*")
    .order("paid_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []) as PaymentHistoryRecord[];
}

export async function getGuests(): Promise<Guest[]> {
  const { data, error } = await getDb()
    .from("guests")
    .select("*")
    .order("id", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Guest;
    return {
      ...r,
      max_pax: typeof r.max_pax === "number" && r.max_pax >= 1 ? r.max_pax : 2,
      invite_code: r.invite_code ?? null,
      rsvp_updated_at: r.rsvp_updated_at ?? null,
    };
  });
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
    sources: (sRes.data ?? []).map((row) => ({
      ...(row as SavingSource),
      frequency: (row as { frequency?: string }).frequency === "once" ? "once" : "monthly",
      target_month_index:
        (row as { target_month_index?: number | null }).target_month_index ?? null,
    })),
    entries: (eRes.data ?? []) as SavingEntry[],
  };
}

export async function getRundownTabs(): Promise<RundownTabRecord[]> {
  const { data, error } = await getDb()
    .from("rundown_tabs")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return DEFAULT_RUNDOWN_TABS;
    throw new Error(error.message);
  }
  return (data && data.length > 0 ? data : DEFAULT_RUNDOWN_TABS) as RundownTabRecord[];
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

const DEFAULT_NOTE_SECTIONS: NoteSectionRecord[] = [
  { slug: "emergency", label: "Daftar Darurat (Emergency)", sort_order: 1 },
  { slug: "perlengkapan", label: "Perlengkapan & Checklist", sort_order: 2 },
  { slug: "catatan", label: "Catatan Umum", sort_order: 3 },
];

export async function getNoteSections(): Promise<NoteSectionRecord[]> {
  const { data, error } = await getDb()
    .from("note_sections")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return DEFAULT_NOTE_SECTIONS;
    throw new Error(error.message);
  }
  return (data && data.length > 0 ? data : DEFAULT_NOTE_SECTIONS) as NoteSectionRecord[];
}

export async function getNoteItems(): Promise<NoteItem[]> {
  const { data, error } = await getDb()
    .from("note_items")
    .select("*")
    .order("pinned", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => {
    const r = row as NoteItem & { note_type?: string | null; note_date?: string | null };
    const noteType =
      r.note_type === "qna" || r.note_type === "checklist" || r.note_type === "text"
        ? r.note_type
        : r.is_checklist
          ? "checklist"
          : "text";
    return {
      ...r,
      note_type: noteType,
      note_date: r.note_date ?? null,
    };
  });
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

export const DEFAULT_INVITATION_CONFIG: InvitationConfig = {
  id: 1,
  invitation_base_url: "",
  is_published: true,
  enable_rsvp: true,
  enable_wishes: true,
  show_rsvp_status: false,
  randomize_cover: false,
  wedding_hashtag: "",
  rsvp_deadline: null,
  rsvp_whatsapp: "",
  hero_subtitle_id: "Pawiwahan & Resepsi Pernikahan",
  hero_subtitle_en: "The Wedding Celebration",
  opening_title_id: "Om Swastyastu",
  opening_title_en: "Om Swastyastu",
  opening_body_id:
    "Atas Asung Kertha Wara Nugraha Ida Sang Hyang Widhi Wasa / Tuhan Yang Maha Esa, kami bermaksud mengundang Bapak/Ibu/Saudara/i pada upacara pernikahan kami.",
  opening_body_en:
    "By the grace of God Almighty, we joyfully invite you to share in the celebration of our wedding ceremony.",
  sloka_sanskrit: "",
  sloka_id: "",
  sloka_en: "",
  sloka_source: "",
  closing_message_id:
    "Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu. Om Shanti, Shanti, Shanti, Om.",
  closing_message_en:
    "It is an honor and a joy for us to welcome your presence and heartfelt blessings on our special day.",
  partner_a_full_name: "",
  partner_a_child_order: "",
  partner_a_father: "",
  partner_a_mother: "",
  partner_a_parents: "",
  partner_a_origin: "",
  partner_a_instagram: "",
  partner_b_full_name: "",
  partner_b_child_order: "",
  partner_b_father: "",
  partner_b_mother: "",
  partner_b_parents: "",
  partner_b_origin: "",
  partner_b_instagram: "",
  main_time_label: "10.00 WITA - Selesai",
  main_venue_name: "",
  main_venue_address: "",
  main_maps_url: "",
  main_maps_embed_url: "",
  events: [],
  gallery_images: [],
  gift_accounts: [],
  stories: [],
  gift_address: "",
  cover_image_url: "",
  couple_image_url: "",
  partner_a_image_url: "",
  partner_b_image_url: "",
  video_url: "",
  live_stream_url: "",
  bgm_url: "",
};

export async function getInvitationConfig(): Promise<InvitationConfig> {
  const { data, error } = await getDb()
    .from("invitation_config")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return DEFAULT_INVITATION_CONFIG;
    throw new Error(error.message);
  }
  if (!data) return DEFAULT_INVITATION_CONFIG;
  const row = data as Partial<InvitationConfig>;
  return {
    ...DEFAULT_INVITATION_CONFIG,
    ...row,
    events: Array.isArray(row.events) ? row.events : [],
    gallery_images: Array.isArray(row.gallery_images) ? row.gallery_images : [],
    gift_accounts: Array.isArray(row.gift_accounts) ? row.gift_accounts : [],
    stories: Array.isArray(row.stories) ? row.stories : [],
  };
}

export async function getWishes(): Promise<WishRecord[]> {
  const { data, error } = await getDb()
    .from("wishes")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return (data ?? []) as WishRecord[];
}
