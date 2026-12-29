"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertSession, clearSessionCookie, setSessionCookie, verifyPin } from "./auth";
import { getDb } from "./db";

const num = z.coerce.number().finite().min(0).max(100_000_000_000);
const intPos = z.coerce.number().int().min(1).max(100_000);
const intNonNeg = z.coerce.number().int().min(0).max(100_000);
const text = z.string().trim().max(300);
const optDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Tanggal tidak valid");

function revalidateAll(...paths: string[]) {
  revalidatePath("/");
  for (const p of paths) revalidatePath(p);
}

// --- Auth ---
export async function loginWithPin(_prev: { error?: string }, formData: FormData): Promise<{ error?: string }> {
  const pin = String(formData.get("pin") ?? "").trim();
  if (!/^\d{6}$/.test(pin)) {
    return { error: "Masukkan 6 digit angka PIN." };
  }
  const ok = await verifyPin(pin);
  if (!ok) {
    // Brief fixed delay to deter rapid guessing
    await new Promise((r) => setTimeout(r, 450));
    return { error: "PIN salah. Coba lagi." };
  }
  await setSessionCookie();
  redirect("/");
}

export async function logout() {
  await clearSessionCookie();
  redirect("/login");
}

// --- Settings ---
const settingsSchema = z.object({
  couple_name: text.min(1),
  partner_a_name: text.min(1),
  partner_b_name: text.min(1),
  wedding_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  location: text.min(1),
  adat_option: z.enum(["paket", "detail"]),
});

export async function updateSettings(formData: FormData) {
  await assertSession();
  const parsed = settingsSchema.parse({
    couple_name: formData.get("couple_name"),
    partner_a_name: formData.get("partner_a_name"),
    partner_b_name: formData.get("partner_b_name"),
    wedding_date: formData.get("wedding_date"),
    location: formData.get("location"),
    adat_option: formData.get("adat_option"),
  });
  const { error } = await getDb()
    .from("settings")
    .update({ ...parsed, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
  revalidateAll("/pengaturan", "/anggaran");
}

export async function setAdatOption(option: "paket" | "detail") {
  await assertSession();
  const valid = z.enum(["paket", "detail"]).parse(option);
  const { error } = await getDb()
    .from("settings")
    .update({ adat_option: valid, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran", "/pengaturan");
}

// --- Budget items ---
const budgetSchema = z.object({
  phase: z.enum(["prewedding", "adat", "resepsi"]),
  option_group: z.enum(["all", "paket", "detail"]),
  section: text.min(1),
  name: text.min(1),
  unit_price: num,
  qty: intNonNeg,
  actual_amount: num,
  status: z.enum(["belum", "dp", "lunas"]),
  notes: text.optional().default(""),
});

export async function saveBudgetItem(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = budgetSchema.parse({
    phase: formData.get("phase"),
    option_group: formData.get("option_group") || "all",
    section: formData.get("section") || "Umum",
    name: formData.get("name"),
    unit_price: formData.get("unit_price") || 0,
    qty: formData.get("qty") || 1,
    actual_amount: formData.get("actual_amount") || 0,
    status: formData.get("status") || "belum",
    notes: formData.get("notes") || "",
  });

  // Normalize option_group so non-adat phases always belong to 'all'
  const row = {
    ...parsed,
    option_group: parsed.phase === "adat" ? (parsed.option_group === "all" ? "paket" : parsed.option_group) : "all",
    unit_price: Math.round(parsed.unit_price),
    actual_amount: Math.round(parsed.actual_amount),
    updated_at: new Date().toISOString(),
  };

  const db = getDb();
  const { error } = idRaw
    ? await db.from("budget_items").update(row).eq("id", Number(idRaw))
    : await db.from("budget_items").insert({ ...row, sort_order: 999 });
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran");
}

export async function deleteBudgetItem(id: number) {
  await assertSession();
  const { error } = await getDb().from("budget_items").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran");
}

// --- Vendor payments ---
const paymentSchema = z.object({
  vendor_name: text.min(1),
  category: text.optional().default(""),
  total_amount: num,
  paid_amount: num,
  status: z.enum(["belum", "dp", "lunas"]),
  deadline: optDate,
  account_note: text.optional().default(""),
});

export async function saveVendorPayment(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = paymentSchema.parse({
    vendor_name: formData.get("vendor_name"),
    category: formData.get("category") || "",
    total_amount: formData.get("total_amount") || 0,
    paid_amount: formData.get("paid_amount") || 0,
    status: formData.get("status") || "belum",
    deadline: String(formData.get("deadline") ?? ""),
    account_note: formData.get("account_note") || "",
  });

  const paid = Math.round(parsed.paid_amount);
  const total = Math.round(parsed.total_amount);
  // Auto-align status when user marks full payment
  const status = total > 0 && paid >= total ? "lunas" : parsed.status;
  const row = { ...parsed, total_amount: total, paid_amount: paid, status, updated_at: new Date().toISOString() };

  const db = getDb();
  const { error } = idRaw
    ? await db.from("vendor_payments").update(row).eq("id", Number(idRaw))
    : await db.from("vendor_payments").insert(row);
  if (error) throw new Error(error.message);
  revalidateAll("/pembayaran");
}

export async function deleteVendorPayment(id: number) {
  await assertSession();
  const { error } = await getDb().from("vendor_payments").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/pembayaran");
}

// --- Guests ---
const guestSchema = z.object({
  name: text.min(1),
  phone: text.optional().default(""),
  group_name: text.min(1),
  address: text.optional().default(""),
  invited: z.boolean(),
  rsvp_status: z.enum(["belum", "hadir", "tidak"]),
  pax: intPos,
  notes: text.optional().default(""),
});

export async function saveGuest(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = guestSchema.parse({
    name: formData.get("name"),
    phone: formData.get("phone") || "",
    group_name: formData.get("group_name") || "Keluarga",
    address: formData.get("address") || "",
    invited: formData.get("invited") === "on" || formData.get("invited") === "true",
    rsvp_status: formData.get("rsvp_status") || "belum",
    pax: formData.get("pax") || 1,
    notes: formData.get("notes") || "",
  });

  const db = getDb();
  const { error } = idRaw
    ? await db.from("guests").update({ ...parsed, updated_at: new Date().toISOString() }).eq("id", Number(idRaw))
    : await db.from("guests").insert(parsed);
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

export async function toggleGuestInvited(id: number, invited: boolean) {
  await assertSession();
  const { error } = await getDb()
    .from("guests")
    .update({ invited, updated_at: new Date().toISOString() })
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

export async function deleteGuest(id: number) {
  await assertSession();
  const { error } = await getDb().from("guests").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

// --- Checklist ---
export async function saveChecklistItem(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = z
    .object({
      timeframe: text.optional().default(""),
      title: text.min(1),
      done: z.boolean(),
      notes: text.optional().default(""),
    })
    .parse({
      timeframe: formData.get("timeframe") || "",
      title: formData.get("title"),
      done: formData.get("done") === "on" || formData.get("done") === "true",
      notes: formData.get("notes") || "",
    });
  const db = getDb();
  const { error } = idRaw
    ? await db.from("checklist_items").update({ ...parsed, updated_at: new Date().toISOString() }).eq("id", Number(idRaw))
    : await db.from("checklist_items").insert({ ...parsed, sort_order: 999 });
  if (error) throw new Error(error.message);
  revalidateAll("/checklist");
}

export async function toggleChecklistDone(id: number, done: boolean) {
  await assertSession();
  const { error } = await getDb()
    .from("checklist_items")
    .update({ done, updated_at: new Date().toISOString() })
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/checklist");
}

export async function deleteChecklistItem(id: number) {
  await assertSession();
  const { error } = await getDb().from("checklist_items").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/checklist");
}

// --- Saving Planner ---
export async function updateSavingGoal(formData: FormData) {
  await assertSession();
  const parsed = z
    .object({
      saving_target: num,
      saving_initial: num,
      saving_start_month: z.string().regex(/^\d{4}-\d{2}$/),
      saving_duration_months: z.coerce.number().int().min(1).max(60),
    })
    .parse({
      saving_target: formData.get("saving_target") || 0,
      saving_initial: formData.get("saving_initial") || 0,
      saving_start_month: formData.get("saving_start_month"),
      saving_duration_months: formData.get("saving_duration_months") || 12,
    });
  const { error } = await getDb()
    .from("settings")
    .update({
      saving_target: Math.round(parsed.saving_target),
      saving_initial: Math.round(parsed.saving_initial),
      saving_start_month: parsed.saving_start_month,
      saving_duration_months: parsed.saving_duration_months,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw new Error(error.message);
  revalidateAll("/tabungan");
}

export async function saveSavingSource(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = z
    .object({
      name: text.min(1),
      partner_a_amount: num,
      partner_b_amount: num,
      notes: text.optional().default(""),
    })
    .parse({
      name: formData.get("name"),
      partner_a_amount: formData.get("partner_a_amount") || 0,
      partner_b_amount: formData.get("partner_b_amount") || 0,
      notes: formData.get("notes") || "",
    });
  const row = {
    ...parsed,
    partner_a_amount: Math.round(parsed.partner_a_amount),
    partner_b_amount: Math.round(parsed.partner_b_amount),
  };
  const db = getDb();
  const { error } = idRaw
    ? await db.from("saving_sources").update(row).eq("id", Number(idRaw))
    : await db.from("saving_sources").insert({ ...row, sort_order: 99 });
  if (error) throw new Error(error.message);
  revalidatePath("/tabungan");
}

export async function deleteSavingSource(id: number) {
  await assertSession();
  const { error } = await getDb().from("saving_sources").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/tabungan");
}

export async function upsertSavingEntry(formData: FormData) {
  await assertSession();
  const parsed = z
    .object({
      month_index: z.coerce.number().int().min(1).max(60),
      month_label: text.min(1),
      year: z.coerce.number().int().min(2020).max(2100),
      actual_amount: num,
      notes: text.optional().default(""),
    })
    .parse({
      month_index: formData.get("month_index"),
      month_label: formData.get("month_label"),
      year: formData.get("year"),
      actual_amount: formData.get("actual_amount") || 0,
      notes: formData.get("notes") || "",
    });
  const { error } = await getDb()
    .from("saving_entries")
    .upsert(
      { ...parsed, actual_amount: Math.round(parsed.actual_amount), updated_at: new Date().toISOString() },
      { onConflict: "month_index" }
    );
  if (error) throw new Error(error.message);
  revalidateAll("/tabungan");
}

// --- Rundown & PIC ---
export async function saveRundownItem(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = z
    .object({
      event_type: z.enum(["ngidih", "hari_h", "pic"]),
      time_slot: text.optional().default(""),
      activity: text.min(1),
      pic: text.optional().default(""),
      notes: text.optional().default(""),
    })
    .parse({
      event_type: formData.get("event_type"),
      time_slot: formData.get("time_slot") || "",
      activity: formData.get("activity"),
      pic: formData.get("pic") || "",
      notes: formData.get("notes") || "",
    });
  const db = getDb();
  const { error } = idRaw
    ? await db.from("rundown_items").update({ ...parsed, updated_at: new Date().toISOString() }).eq("id", Number(idRaw))
    : await db.from("rundown_items").insert({ ...parsed, sort_order: 999 });
  if (error) throw new Error(error.message);
  revalidatePath("/rundown");
}

export async function deleteRundownItem(id: number) {
  await assertSession();
  const { error } = await getDb().from("rundown_items").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/rundown");
}

// --- Vendors ---
export async function saveVendor(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = z
    .object({
      category: text.min(1),
      name: text.min(1),
      phone: text.optional().default(""),
      instagram: text.optional().default(""),
      notes: text.optional().default(""),
    })
    .parse({
      category: formData.get("category") || "Lainnya",
      name: formData.get("name"),
      phone: formData.get("phone") || "",
      instagram: formData.get("instagram") || "",
      notes: formData.get("notes") || "",
    });
  const db = getDb();
  const { error } = idRaw
    ? await db.from("vendors").update(parsed).eq("id", Number(idRaw))
    : await db.from("vendors").insert({ ...parsed, sort_order: 999 });
  if (error) throw new Error(error.message);
  revalidatePath("/vendor");
}

export async function deleteVendor(id: number) {
  await assertSession();
  const { error } = await getDb().from("vendors").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/vendor");
}
