"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  assertSession,
  buildSignedPreviewUrl,
  clearSessionCookie,
  getTrustedClientIp,
  setSessionCookie,
  verifyPin,
} from "./auth";
import { getDb, getInvitationConfig } from "./db";
import { checkPersistentRateLimit } from "./rate-limit";
import {
  hasBlockedInviteWord,
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  normalizeInviteCode,
} from "./format";
import { triggerInvitationRevalidate } from "./revalidate-invitation";
import { deleteOrphanedInvitationAssets } from "./storage";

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
  const ip = getTrustedClientIp(await headers());
  const loginKey = `login:${ip}`;
  const preCheck = await checkPersistentRateLimit(loginKey, 5, 900, 900, false);
  if (!preCheck.allowed) {
    const mins = Math.max(1, Math.ceil(preCheck.retryAfterSeconds / 60));
    return { error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${mins} menit.` };
  }

  const pin = String(formData.get("pin") ?? "").trim();
  if (!/^\d{6}$/.test(pin)) {
    return { error: "Masukkan 6 digit angka PIN." };
  }
  const ok = await verifyPin(pin);
  if (!ok) {
    const bumped = await checkPersistentRateLimit(loginKey, 5, 900, 900, true);
    await new Promise((r) => setTimeout(r, 450));
    if (!bumped.allowed) {
      const mins = Math.max(1, Math.ceil(bumped.retryAfterSeconds / 60));
      return { error: `Terlalu banyak percobaan PIN salah. Coba lagi dalam ${mins} menit.` };
    }
    return { error: `PIN salah. Sisa percobaan: ${bumped.remaining}.` };
  }
  await setSessionCookie();
  redirect("/");
}

export async function getSignedInvitationPreviewUrl(
  baseUrl: string,
  previewName: string
): Promise<string> {
  await assertSession();
  return buildSignedPreviewUrl(baseUrl, previewName);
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
  revalidateAll("/pengaturan", "/anggaran", "/tabungan");
}

export async function setAdatOption(option: "paket" | "detail") {
  await assertSession();
  const valid = z.enum(["paket", "detail"]).parse(option);
  const { error } = await getDb()
    .from("settings")
    .update({ adat_option: valid, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran", "/pengaturan", "/tabungan");
}

// --- Budget phases, categories & items ---
const PHASE_COLORS_ALLOWED = new Set(["#243b32", "#9a5b3c", "#9c7624", "#4a5568", "#6b4c7a"]);

function slugifyPhase(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function createBudgetPhase(formData: FormData) {
  await assertSession();
  const label = z.string().trim().min(1, "Nama section wajib diisi").max(60).parse(formData.get("label"));
  const rawColor = String(formData.get("color") ?? "#243b32").trim();
  const color = PHASE_COLORS_ALLOWED.has(rawColor) ? rawColor : "#243b32";

  const db = getDb();
  const { data: existing, error: listErr } = await db.from("budget_phases").select("slug, sort_order");
  if (listErr) throw new Error(listErr.message);

  const taken = new Set((existing ?? []).map((r) => r.slug as string));
  const base = slugifyPhase(label) || "section";
  let slug = base;
  let counter = 2;
  while (taken.has(slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }

  const maxSort = (existing ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order ?? 0)), 0);
  const { error } = await db.from("budget_phases").insert({
    slug,
    label,
    color,
    sort_order: maxSort + 1,
  });
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran");
}

export async function createBudgetCategory(formData: FormData) {
  await assertSession();
  const phase = z.string().trim().min(1).max(60).parse(formData.get("phase"));
  const name = z.string().trim().min(1, "Nama kategori wajib diisi").max(120).parse(formData.get("name"));

  const db = getDb();
  const { data: existing } = await db
    .from("budget_categories")
    .select("sort_order")
    .eq("phase", phase);
  const maxSort = (existing ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order ?? 0)), 0);

  const { error } = await db
    .from("budget_categories")
    .upsert({ phase, name, sort_order: maxSort + 1 }, { onConflict: "phase,name" });
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran");
}

export async function deleteBudgetPhase(slug: string) {
  await assertSession();
  const validSlug = z.string().trim().min(1).max(60).parse(slug);
  const db = getDb();
  const { error: itemsErr } = await db.from("budget_items").delete().eq("phase", validSlug);
  if (itemsErr) throw new Error(itemsErr.message);
  const { error: catsErr } = await db.from("budget_categories").delete().eq("phase", validSlug);
  if (catsErr && catsErr.code !== "42P01" && catsErr.code !== "PGRST205") {
    throw new Error(catsErr.message);
  }
  const { error: phaseErr } = await db.from("budget_phases").delete().eq("slug", validSlug);
  if (phaseErr) throw new Error(phaseErr.message);
  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function renameBudgetPhase(formData: FormData) {
  await assertSession();
  const slug = z.string().trim().min(1).max(60).parse(formData.get("slug"));
  const label = z.string().trim().min(1, "Nama section wajib diisi").max(60).parse(formData.get("label"));
  const rawColor = String(formData.get("color") ?? "#243b32").trim();
  const color = PHASE_COLORS_ALLOWED.has(rawColor) ? rawColor : "#243b32";

  const { error } = await getDb()
    .from("budget_phases")
    .update({ label, color })
    .eq("slug", slug);
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function renameBudgetCategory(formData: FormData) {
  await assertSession();
  const phase = z.string().trim().min(1).max(60).parse(formData.get("phase"));
  const oldName = z.string().trim().min(1).max(120).parse(formData.get("old_name"));
  const newName = z.string().trim().min(1, "Nama kategori wajib diisi").max(120).parse(formData.get("new_name"));
  if (oldName === newName) return;

  const db = getDb();
  const { data: conflict } = await db
    .from("budget_categories")
    .select("id")
    .eq("phase", phase)
    .eq("name", newName)
    .maybeSingle();
  if (conflict) {
    throw new Error(`Kategori "${newName}" sudah ada di section ini.`);
  }

  const { data: oldCat } = await db
    .from("budget_categories")
    .select("id")
    .eq("phase", phase)
    .eq("name", oldName)
    .maybeSingle();

  if (oldCat) {
    const { error: catErr } = await db
      .from("budget_categories")
      .update({ name: newName })
      .eq("id", oldCat.id);
    if (catErr) throw new Error(catErr.message);
  } else {
    const { error: insErr } = await db
      .from("budget_categories")
      .insert({ phase, name: newName, sort_order: 999 });
    if (insErr && insErr.code !== "42P01" && insErr.code !== "PGRST205") {
      throw new Error(insErr.message);
    }
  }

  const { data: updatedItems, error: itemErr } = await db
    .from("budget_items")
    .update({ section: newName, updated_at: new Date().toISOString() })
    .eq("phase", phase)
    .eq("section", oldName)
    .select("id");
  if (itemErr) throw new Error(itemErr.message);

  const ids = (updatedItems ?? []).map((r) => r.id as number);
  if (ids.length > 0) {
    await db
      .from("vendor_payments")
      .update({ category: newName, updated_at: new Date().toISOString() })
      .in("budget_item_id", ids)
      .eq("category", oldName);
  }

  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function deleteBudgetCategory(phase: string, name: string) {
  await assertSession();
  const validPhase = z.string().trim().min(1).max(60).parse(phase);
  const validName = z.string().trim().min(1).max(120).parse(name);
  const db = getDb();
  const { error: itemsErr } = await db
    .from("budget_items")
    .delete()
    .eq("phase", validPhase)
    .eq("section", validName);
  if (itemsErr) throw new Error(itemsErr.message);
  const { error: catErr } = await db
    .from("budget_categories")
    .delete()
    .eq("phase", validPhase)
    .eq("name", validName);
  if (catErr && catErr.code !== "42P01" && catErr.code !== "PGRST205") {
    throw new Error(catErr.message);
  }
  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

async function insertPaymentHistoryEntry(entry: {
  vendor_payment_id: number;
  budget_item_id: number | null;
  amount: number;
  status_after: "belum" | "dp" | "lunas";
  source: "pembayaran" | "anggaran";
  notes: string;
}) {
  const { error } = await getDb().from("payment_history").insert({
    ...entry,
    amount: Math.max(0, Math.round(entry.amount)),
  });
  if (error && error.code !== "42P01" && error.code !== "PGRST205") {
    throw new Error(error.message);
  }
}

async function syncBudgetItemToPayment(
  itemId: number,
  itemData: {
    name: string;
    section: string;
    estimated: number;
    actual: number;
    status: "belum" | "dp" | "lunas";
    included_in_id: number | null;
  },
  prevActual: number,
  prevStatus: string
) {
  if (itemData.included_in_id !== null) return;
  const db = getDb();
  const { data: existing, error: findErr } = await db
    .from("vendor_payments")
    .select("id, total_amount, paid_amount, status")
    .eq("budget_item_id", itemId)
    .maybeSingle();
  if (findErr) {
    // Column budget_item_id may not exist if migration 0003 hasn't been applied
    if (findErr.code === "42703" || findErr.code === "PGRST204") return;
    throw new Error(findErr.message);
  }

  const changed = itemData.actual !== prevActual || itemData.status !== prevStatus;
  if (existing) {
    const total = itemData.estimated > 0
      ? Math.max(itemData.estimated, itemData.actual)
      : Number(existing.total_amount ?? 0);
    const { error: updErr } = await db
      .from("vendor_payments")
      .update({
        total_amount: total,
        paid_amount: itemData.actual,
        status: itemData.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
    if (updErr) throw new Error(updErr.message);

    if (changed && (itemData.actual > 0 || itemData.status !== "belum")) {
      await insertPaymentHistoryEntry({
        vendor_payment_id: existing.id,
        budget_item_id: itemId,
        amount: Math.max(0, itemData.actual - prevActual),
        status_after: itemData.status,
        source: "anggaran",
        notes: itemData.status === "lunas" ? "Pelunasan via Anggaran" : "DP / Pembayaran via Anggaran",
      });
    }
  } else if (itemData.actual > 0 || itemData.status === "dp" || itemData.status === "lunas") {
    const { data: inserted, error: insErr } = await db
      .from("vendor_payments")
      .insert({
        vendor_name: itemData.name,
        category: itemData.section,
        total_amount: Math.max(itemData.estimated, itemData.actual),
        paid_amount: itemData.actual,
        status: itemData.status,
        budget_item_id: itemId,
      })
      .select("id")
      .single();
    if (insErr) throw new Error(insErr.message);

    await insertPaymentHistoryEntry({
      vendor_payment_id: inserted.id,
      budget_item_id: itemId,
      amount: itemData.actual,
      status_after: itemData.status,
      source: "anggaran",
      notes: itemData.status === "lunas" ? "Pelunasan via Anggaran" : "DP / Pembayaran via Anggaran",
    });
  }
}

const budgetSchema = z.object({
  phase: z.string().trim().min(1).max(60),
  option_group: z.enum(["all", "paket", "detail"]),
  section: text.min(1),
  name: text.min(1),
  unit_price: num,
  qty: intNonNeg,
  actual_amount: num,
  status: z.enum(["belum", "dp", "lunas"]),
  notes: text.optional().default(""),
  included_in_id: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v > 0), "Referensi item induk tidak valid"),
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
    included_in_id: String(formData.get("included_in_id") ?? ""),
  });

  const db = getDb();
  const currentId = idRaw ? Number(idRaw) : null;
  let prevActual = 0;
  let prevStatus = "belum";
  if (currentId) {
    const { data: prev } = await db
      .from("budget_items")
      .select("actual_amount, status")
      .eq("id", currentId)
      .maybeSingle();
    prevActual = Number(prev?.actual_amount ?? 0);
    prevStatus = String(prev?.status ?? "belum");
  }

  if (parsed.included_in_id !== null) {
    if (currentId !== null && parsed.included_in_id === currentId) {
      throw new Error("Item tidak dapat dimasukkan ke dirinya sendiri.");
    }
    const { data: parent, error: parentErr } = await db
      .from("budget_items")
      .select("id, phase, section, option_group, included_in_id")
      .eq("id", parsed.included_in_id)
      .single();
    if (parentErr || !parent) throw new Error("Item induk tidak ditemukan.");
    if (parent.included_in_id != null) {
      throw new Error("Item induk tidak boleh merupakan item yang sudah termasuk di paket lain.");
    }
    // Q2: Auto-place linked child directly under its parent's section, category, and option_group
    parsed.phase = String(parent.phase);
    parsed.section = String(parent.section);
    parsed.option_group = (parent.option_group as "all" | "paket" | "detail") ?? "all";
  }

  const isIncluded = parsed.included_in_id !== null;
  // Normalize option_group so non-adat phases always belong to 'all'
  const row = {
    ...parsed,
    option_group: parsed.phase === "adat" ? (parsed.option_group === "all" ? "paket" : parsed.option_group) : "all",
    unit_price: isIncluded ? 0 : Math.round(parsed.unit_price),
    qty: isIncluded ? 1 : parsed.qty,
    actual_amount: isIncluded ? 0 : Math.round(parsed.actual_amount),
    status: isIncluded ? ("lunas" as const) : parsed.status,
    updated_at: new Date().toISOString(),
  };

  // Ensure category exists in budget_categories (ignore if migration 0002 not applied yet)
  await db
    .from("budget_categories")
    .upsert({ phase: row.phase, name: row.section, sort_order: 999 }, { onConflict: "phase,name", ignoreDuplicates: true });

  let savedId = currentId;
  if (currentId) {
    const { error } = await db.from("budget_items").update(row).eq("id", currentId);
    if (error) throw new Error(error.message);
  } else {
    const { data: inserted, error } = await db
      .from("budget_items")
      .insert({ ...row, sort_order: 999 })
      .select("id")
      .single();
    if (error || !inserted) throw new Error(error?.message ?? "Gagal menambah item.");
    savedId = inserted.id;
  }

  if (savedId) {
    await syncBudgetItemToPayment(
      savedId,
      {
        name: row.name,
        section: row.section,
        estimated: row.unit_price * row.qty,
        actual: row.actual_amount,
        status: row.status,
        included_in_id: row.included_in_id,
      },
      prevActual,
      prevStatus
    );
  }

  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function deleteBudgetItem(id: number) {
  await assertSession();
  const { error } = await getDb().from("budget_items").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function deleteBudgetItems(ids: number[]) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(500).parse(ids);
  const { error } = await getDb().from("budget_items").delete().in("id", validIds);
  if (error) throw new Error(error.message);
  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function bulkUpdateBudgetItems(formData: FormData) {
  await assertSession();
  const rawIds = String(formData.get("ids") ?? "").trim();
  const parsedIds = z
    .array(z.number().int().positive())
    .min(1, "Pilih minimal 1 item")
    .max(500)
    .parse(
      rawIds
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    );

  const includedMode = z.enum(["keep", "link", "unlink"]).parse(formData.get("included_mode") || "keep");
  const moveSection = formData.get("move_section") === "on" || formData.get("move_section") === "true";
  const targetPhase = z.string().trim().max(60).parse(formData.get("phase") || "");
  const targetSection = text.optional().default("").parse(formData.get("section") || "");
  const optionGroupMode = z.enum(["keep", "all", "paket", "detail"]).parse(formData.get("option_group") || "keep");
  const statusMode = z.enum(["keep", "belum", "dp", "lunas"]).parse(formData.get("status") || "keep");

  const db = getDb();
  const idSet = new Set(parsedIds);
  const now = new Date().toISOString();

  if (includedMode === "link") {
    const parentId = z.coerce.number().int().positive("Pilih item induk / paket").parse(formData.get("included_in_id"));
    if (idSet.has(parentId)) {
      throw new Error("Item tidak dapat dimasukkan ke dirinya sendiri.");
    }
    const { data: parent, error: parentErr } = await db
      .from("budget_items")
      .select("id, phase, section, option_group, included_in_id")
      .eq("id", parentId)
      .single();
    if (parentErr || !parent) throw new Error("Item induk tidak ditemukan.");
    if (parent.included_in_id != null) {
      throw new Error("Item induk tidak boleh merupakan item yang sudah termasuk di paket lain.");
    }
    const { data: childCheck } = await db
      .from("budget_items")
      .select("id")
      .in("included_in_id", parsedIds)
      .limit(1);
    if (childCheck && childCheck.length > 0) {
      throw new Error("Salah satu item terpilih sudah menjadi induk bagi item lain.");
    }

    const { error: updErr } = await db
      .from("budget_items")
      .update({
        phase: String(parent.phase),
        section: String(parent.section),
        option_group: String(parent.option_group ?? "all"),
        included_in_id: parent.id,
        unit_price: 0,
        qty: 1,
        actual_amount: 0,
        status: "lunas",
        updated_at: now,
      })
      .in("id", parsedIds);
    if (updErr) throw new Error(updErr.message);

    revalidateAll("/anggaran", "/pembayaran", "/tabungan");
    return;
  }

  if (moveSection && (!targetPhase || !targetSection)) {
    throw new Error("Section dan kategori tujuan wajib diisi.");
  }

  if (moveSection) {
    await db
      .from("budget_categories")
      .upsert(
        { phase: targetPhase, name: targetSection, sort_order: 999 },
        { onConflict: "phase,name", ignoreDuplicates: true }
      );
  }

  const { data: rows, error: fetchErr } = await db
    .from("budget_items")
    .select("id, name, phase, section, option_group, estimated_amount, actual_amount, status, included_in_id")
    .in("id", parsedIds);
  if (fetchErr || !rows) throw new Error(fetchErr?.message ?? "Gagal membaca item terpilih.");

  for (const item of rows) {
    const itemId = Number(item.id);
    const prevActual = Number(item.actual_amount ?? 0);
    const prevStatus = String(item.status ?? "belum") as "belum" | "dp" | "lunas";
    const estimated = Number(item.estimated_amount ?? 0);

    const nextIncludedId = includedMode === "unlink" ? null : (item.included_in_id as number | null);
    const isLinkedChild = nextIncludedId !== null;

    // Keep linked children anchored to their parent if parent wasn't moved alongside them
    const canMove = moveSection && !isLinkedChild;
    const nextPhase = canMove ? targetPhase : String(item.phase);
    const nextSection = canMove ? targetSection : String(item.section);

    let nextOptionGroup = String(item.option_group ?? "all") as "all" | "paket" | "detail";
    if (nextPhase !== "adat") {
      nextOptionGroup = "all";
    } else if (optionGroupMode === "paket" || optionGroupMode === "detail") {
      nextOptionGroup = optionGroupMode;
    } else if (nextOptionGroup === "all") {
      nextOptionGroup = "paket";
    }

    let nextStatus: "belum" | "dp" | "lunas" = prevStatus;
    let nextActual = prevActual;
    if (!isLinkedChild && statusMode !== "keep") {
      nextStatus = statusMode;
      if (statusMode === "lunas" && prevActual === 0) {
        nextActual = estimated;
      }
    }

    const { error: updErr } = await db
      .from("budget_items")
      .update({
        phase: nextPhase,
        section: nextSection,
        option_group: nextOptionGroup,
        included_in_id: nextIncludedId,
        status: nextStatus,
        actual_amount: nextActual,
        updated_at: now,
      })
      .eq("id", itemId);
    if (updErr) throw new Error(updErr.message);

    if (!isLinkedChild && (nextStatus !== prevStatus || nextActual !== prevActual)) {
      await syncBudgetItemToPayment(
        itemId,
        {
          name: String(item.name),
          section: nextSection,
          estimated,
          actual: nextActual,
          status: nextStatus,
          included_in_id: null,
        },
        prevActual,
        prevStatus
      );
    }
  }

  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
}

export async function reorderBudgetItems(orderedIds: number[]) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(1000).parse(orderedIds);
  const db = getDb();
  const { data: currentRows, error: fetchErr } = await db
    .from("budget_items")
    .select("id, sort_order")
    .in("id", validIds)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (fetchErr) throw new Error(fetchErr.message);

  const slots = (currentRows ?? []).map((r) => Number(r.sort_order ?? 0));
  const hasUniqueSlots = slots.length === validIds.length && new Set(slots).size === slots.length;
  const now = new Date().toISOString();
  const results = await Promise.all(
    validIds.map((id, idx) =>
      db
        .from("budget_items")
        .update({ sort_order: hasUniqueSlots ? slots[idx] : idx + 1, updated_at: now })
        .eq("id", id)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  revalidateAll("/anggaran");
}

export async function reorderBudgetCategories(phase: string, orderedNames: string[]) {
  await assertSession();
  const validPhase = z.string().trim().min(1).max(60).parse(phase);
  const validNames = z.array(z.string().trim().min(1).max(120)).min(1).max(500).parse(orderedNames);
  const db = getDb();
  const results = await Promise.all(
    validNames.map((name, idx) =>
      db
        .from("budget_categories")
        .upsert({ phase: validPhase, name, sort_order: idx + 1 }, { onConflict: "phase,name" })
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  revalidateAll("/anggaran");
}

export async function markBudgetItemPaid(id: number) {
  await assertSession();
  const validId = z.number().int().positive().parse(id);
  const db = getDb();
  const { data, error: fetchError } = await db
    .from("budget_items")
    .select("name, section, estimated_amount, actual_amount, status, included_in_id")
    .eq("id", validId)
    .single();
  if (fetchError || !data) throw new Error(fetchError?.message ?? "Item tidak ditemukan");
  if (data.included_in_id != null) return;
  const prevActual = Number(data.actual_amount ?? 0);
  const prevStatus = String(data.status ?? "belum");
  const estimated = Number(data.estimated_amount ?? 0);
  const nextActual = prevActual > 0 ? prevActual : estimated;
  const { error } = await db
    .from("budget_items")
    .update({
      status: "lunas",
      actual_amount: nextActual,
      updated_at: new Date().toISOString(),
    })
    .eq("id", validId);
  if (error) throw new Error(error.message);

  await syncBudgetItemToPayment(
    validId,
    {
      name: String(data.name),
      section: String(data.section),
      estimated,
      actual: nextActual,
      status: "lunas",
      included_in_id: null,
    },
    prevActual,
    prevStatus
  );

  revalidateAll("/anggaran", "/pembayaran", "/tabungan");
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
  budget_item_id: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v > 0), "Item anggaran tidak valid"),
});

async function syncPaymentToBudgetItem(
  paymentId: number,
  budgetItemId: number | null | undefined,
  paid: number,
  status: "belum" | "dp" | "lunas",
  prevPaid: number,
  prevStatus: string,
  historyNote?: string,
  forceHistory = false
) {
  if (budgetItemId != null) {
    const { error: itemErr } = await getDb()
      .from("budget_items")
      .update({
        actual_amount: paid,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", budgetItemId);
    if (itemErr) throw new Error(itemErr.message);
  }

  const changed = forceHistory || paid !== prevPaid || (status !== prevStatus && (paid > 0 || status !== "belum"));
  if (changed && (paid > 0 || status !== "belum" || forceHistory)) {
    await insertPaymentHistoryEntry({
      vendor_payment_id: paymentId,
      budget_item_id: budgetItemId ?? null,
      amount: Math.max(0, paid - prevPaid),
      status_after: status,
      source: "pembayaran",
      notes: historyNote ?? (status === "lunas" ? "Pelunasan via Pembayaran" : "DP / Pembayaran dicatat"),
    });
  }
}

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
    budget_item_id: String(formData.get("budget_item_id") ?? ""),
  });

  const paid = Math.round(parsed.paid_amount);
  const total = Math.round(parsed.total_amount);
  // Auto-align status when user marks full payment or partial payment
  const status = total > 0 && paid >= total ? "lunas" : paid > 0 && parsed.status === "belum" ? "dp" : parsed.status;
  const row = { ...parsed, total_amount: total, paid_amount: paid, status, updated_at: new Date().toISOString() };

  const db = getDb();
  const currentId = idRaw ? Number(idRaw) : null;
  let prevPaid = 0;
  let prevStatus = "belum";
  if (currentId) {
    const { data: prev } = await db
      .from("vendor_payments")
      .select("paid_amount, status")
      .eq("id", currentId)
      .maybeSingle();
    prevPaid = Number(prev?.paid_amount ?? 0);
    prevStatus = String(prev?.status ?? "belum");
  }

  let savedId = currentId;
  if (currentId) {
    const { error } = await db.from("vendor_payments").update(row).eq("id", currentId);
    if (error) throw new Error(error.message);
  } else {
    const { data: inserted, error } = await db.from("vendor_payments").insert(row).select("id").single();
    if (error || !inserted) throw new Error(error?.message ?? "Gagal menyimpan pembayaran.");
    savedId = inserted.id;
  }

  if (savedId) {
    await syncPaymentToBudgetItem(savedId, row.budget_item_id, paid, status, prevPaid, prevStatus);
  }

  revalidateAll("/pembayaran", "/anggaran");
}

export async function recordVendorPayment(formData: FormData) {
  await assertSession();
  const paymentId = z.coerce.number().int().positive().parse(formData.get("vendor_payment_id"));
  const amount = Math.round(num.refine((v) => v > 0, "Nominal pembayaran harus lebih dari 0").parse(formData.get("amount")));
  const notes = text.optional().default("").parse(formData.get("notes") || "");

  const db = getDb();
  const { data: current, error: fetchErr } = await db
    .from("vendor_payments")
    .select("id, total_amount, paid_amount, status, budget_item_id")
    .eq("id", paymentId)
    .single();
  if (fetchErr || !current) throw new Error(fetchErr?.message ?? "Data vendor tidak ditemukan");

  const prevPaid = Number(current.paid_amount ?? 0);
  const prevStatus = String(current.status ?? "belum");
  const total = Number(current.total_amount ?? 0);
  const nextPaid = prevPaid + amount;
  const nextStatus: "belum" | "dp" | "lunas" =
    total > 0 && nextPaid >= total ? "lunas" : nextPaid > 0 ? "dp" : "belum";

  const { error: updErr } = await db
    .from("vendor_payments")
    .update({
      paid_amount: nextPaid,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", paymentId);
  if (updErr) throw new Error(updErr.message);

  await syncPaymentToBudgetItem(
    paymentId,
    current.budget_item_id as number | null | undefined,
    nextPaid,
    nextStatus,
    prevPaid,
    prevStatus,
    notes || (nextStatus === "lunas" ? "Pelunasan via Pembayaran" : "Cicilan / DP via Pembayaran"),
    true
  );

  revalidateAll("/pembayaran", "/anggaran");
}

export async function deleteVendorPayment(id: number) {
  await assertSession();
  const { error } = await getDb().from("vendor_payments").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/pembayaran", "/anggaran");
}

export async function markVendorPaymentPaid(id: number) {
  await assertSession();
  const validId = z.number().int().positive().parse(id);
  const db = getDb();
  const { data, error: fetchError } = await db
    .from("vendor_payments")
    .select("total_amount, paid_amount, status, budget_item_id")
    .eq("id", validId)
    .single();
  if (fetchError || !data) throw new Error(fetchError?.message ?? "Data pembayaran tidak ditemukan");
  const total = Number(data.total_amount ?? 0);
  const prevPaid = Number(data.paid_amount ?? 0);
  const prevStatus = String(data.status ?? "belum");
  const { error } = await db
    .from("vendor_payments")
    .update({
      paid_amount: total,
      status: "lunas",
      updated_at: new Date().toISOString(),
    })
    .eq("id", validId);
  if (error) throw new Error(error.message);

  await syncPaymentToBudgetItem(
    validId,
    data.budget_item_id as number | null | undefined,
    total,
    "lunas",
    prevPaid,
    prevStatus,
    "Pelunasan penuh via Pembayaran",
    true
  );

  revalidateAll("/pembayaran", "/anggaran");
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
  max_pax: z.coerce.number().int().min(1).max(200).default(2),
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
    max_pax: formData.get("max_pax") || Math.max(2, Number(formData.get("pax") || 2)),
    notes: formData.get("notes") || "",
  });

  const db = getDb();
  const { error } = idRaw
    ? await db.from("guests").update({ ...parsed, updated_at: new Date().toISOString() }).eq("id", Number(idRaw))
    : await db.from("guests").insert(parsed);
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

function createServerInviteCode(): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += INVITE_CODE_ALPHABET[randomInt(0, INVITE_CODE_ALPHABET.length)];
  }
  return code.toUpperCase();
}

export async function generateGuestInviteCodes(ids: number[], regenerate = false): Promise<{ updated: number }> {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(1000).parse(ids);
  const db = getDb();

  const [{ data: existingRows, error: existingErr }, { data: targetRows, error: targetErr }] = await Promise.all([
    db.from("guests").select("invite_code").not("invite_code", "is", null),
    db.from("guests").select("id, name, invite_code").in("id", validIds),
  ]);
  if (existingErr) throw new Error(existingErr.message);
  if (targetErr) throw new Error(targetErr.message);

  const usedCodes = new Set(
    (existingRows ?? [])
      .map((r) => normalizeInviteCode((r as { invite_code?: string | null }).invite_code))
      .filter(Boolean)
  );

  let updated = 0;
  const now = new Date().toISOString();
  for (const row of (targetRows ?? []) as Array<{ id: number; name: string; invite_code: string | null }>) {
    if (!regenerate && row.invite_code) continue;
    let code = "";
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const candidate = createServerInviteCode();
      if (!hasBlockedInviteWord(candidate) && !usedCodes.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      throw new Error("Gagal menghasilkan kode undangan unik. Silakan coba lagi.");
    }
    usedCodes.add(code);
    const { error } = await db
      .from("guests")
      .update({ invite_code: code, updated_at: now })
      .eq("id", row.id);
    if (error) throw new Error(error.message);
    updated += 1;
  }

  revalidateAll("/tamu");
  return { updated };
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

export async function updateGuestRsvp(id: number, rsvpStatus: "belum" | "hadir" | "tidak") {
  await assertSession();
  const validStatus = z.enum(["belum", "hadir", "tidak"]).parse(rsvpStatus);
  const { error } = await getDb()
    .from("guests")
    .update({ rsvp_status: validStatus, updated_at: new Date().toISOString() })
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

export async function updateGuestPax(id: number, pax: number) {
  await assertSession();
  const validId = z.number().int().positive().parse(id);
  const validPax = intPos.parse(pax);
  const { error } = await getDb()
    .from("guests")
    .update({ pax: validPax, updated_at: new Date().toISOString() })
    .eq("id", validId);
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

export async function bulkSetGuestsInvited(ids: number[], invited: boolean) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(1000).parse(ids);
  const { error } = await getDb()
    .from("guests")
    .update({ invited, updated_at: new Date().toISOString() })
    .in("id", validIds);
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

export async function bulkDeleteGuests(ids: number[]) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(1000).parse(ids);
  const { error } = await getDb().from("guests").delete().in("id", validIds);
  if (error) throw new Error(error.message);
  revalidateAll("/tamu");
}

export async function updateGuestInviteTemplate(formData: FormData) {
  await assertSession();
  const tpl = z.string().trim().min(1, "Template pesan wajib diisi").max(2500).parse(formData.get("wa_invite_template"));
  const { error } = await getDb()
    .from("settings")
    .update({ wa_invite_template: tpl, updated_at: new Date().toISOString() })
    .eq("id", 1);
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

export async function deleteChecklistItems(ids: number[]) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(500).parse(ids);
  const { error } = await getDb().from("checklist_items").delete().in("id", validIds);
  if (error) throw new Error(error.message);
  revalidateAll("/checklist");
}

async function reorderTableRows(
  table: "checklist_items" | "rundown_items" | "note_items",
  orderedIds: number[],
  paths: string[]
) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(1000).parse(orderedIds);
  const db = getDb();
  const now = new Date().toISOString();
  const results = await Promise.all(
    validIds.map((id, idx) => db.from(table).update({ sort_order: idx + 1, updated_at: now }).eq("id", id))
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  revalidateAll(...paths);
}

export async function reorderChecklistItems(orderedIds: number[]) {
  await reorderTableRows("checklist_items", orderedIds, ["/checklist"]);
}

// --- Saving Planner ---
export async function updateSavingGoal(formData: FormData) {
  await assertSession();
  const syncRaw = formData.get("saving_sync_budget");
  const savingSyncBudget = syncRaw === "true" || syncRaw === "on";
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
  const basePayload = {
    saving_target: Math.round(parsed.saving_target),
    saving_initial: Math.round(parsed.saving_initial),
    saving_start_month: parsed.saving_start_month,
    saving_duration_months: parsed.saving_duration_months,
    updated_at: new Date().toISOString(),
  };
  const db = getDb();
  const { error } = await db
    .from("settings")
    .update({ ...basePayload, saving_sync_budget: savingSyncBudget })
    .eq("id", 1);
  if (error) {
    const missingColumn = error.code === "PGRST204" || error.code === "42703" || error.message.includes("saving_sync_budget");
    if (missingColumn && savingSyncBudget) {
      const { error: legacyErr } = await db.from("settings").update(basePayload).eq("id", 1);
      if (legacyErr) throw new Error(legacyErr.message);
      revalidateAll("/tabungan");
      return;
    }
    if (missingColumn) {
      throw new Error("Jalankan migrasi supabase/migrations/0006_saving_sync_budget.sql di Supabase SQL Editor untuk memakai target manual.");
    }
    throw new Error(error.message);
  }
  revalidateAll("/tabungan");
}

export async function saveSavingSource(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const rawMonth = String(formData.get("target_month_index") ?? "").trim();
  const parsed = z
    .object({
      name: text.min(1),
      frequency: z.enum(["monthly", "once"]).default("monthly"),
      target_month_index: z.coerce.number().int().min(1).max(60).nullable(),
      partner_a_amount: num,
      partner_b_amount: num,
      notes: text.optional().default(""),
    })
    .parse({
      name: formData.get("name"),
      frequency: formData.get("frequency") || "monthly",
      target_month_index: rawMonth === "" ? null : rawMonth,
      partner_a_amount: formData.get("partner_a_amount") || 0,
      partner_b_amount: formData.get("partner_b_amount") || 0,
      notes: formData.get("notes") || "",
    });
  const row = {
    ...parsed,
    target_month_index: parsed.frequency === "once" ? parsed.target_month_index : null,
    partner_a_amount: Math.round(parsed.partner_a_amount),
    partner_b_amount: Math.round(parsed.partner_b_amount),
  };
  const db = getDb();
  const { error } = idRaw
    ? await db.from("saving_sources").update(row).eq("id", Number(idRaw))
    : await db.from("saving_sources").insert({ ...row, sort_order: 99 });

  if (error) {
    const missingFreq = error.message.includes("frequency");
    const missingMonth = error.message.includes("target_month_index");
    const missingAny = error.code === "PGRST204" || error.code === "42703" || missingFreq || missingMonth;
    if (missingAny) {
      if (missingMonth && row.target_month_index !== null) {
        throw new Error("Jalankan migrasi supabase/migrations/0007_saving_source_month.sql di Supabase SQL Editor untuk memilih bulan sumber dana 1x.");
      }
      if (missingFreq && row.frequency === "once") {
        throw new Error("Jalankan migrasi supabase/migrations/0005_saving_source_frequency.sql di Supabase SQL Editor untuk menyimpan sumber dana 1x.");
      }
      const fallbackRow = missingFreq
        ? {
            name: row.name,
            partner_a_amount: row.partner_a_amount,
            partner_b_amount: row.partner_b_amount,
            notes: row.notes,
          }
        : {
            name: row.name,
            frequency: row.frequency,
            partner_a_amount: row.partner_a_amount,
            partner_b_amount: row.partner_b_amount,
            notes: row.notes,
          };
      const { error: legacyErr } = idRaw
        ? await db.from("saving_sources").update(fallbackRow).eq("id", Number(idRaw))
        : await db.from("saving_sources").insert({ ...fallbackRow, sort_order: 99 });
      if (legacyErr) throw new Error(legacyErr.message);
      revalidateAll("/tabungan");
      return;
    }
    throw new Error(error.message);
  }
  revalidateAll("/tabungan");
}

export async function deleteSavingSource(id: number) {
  await assertSession();
  const { error } = await getDb().from("saving_sources").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/tabungan");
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

export async function deleteSavingEntry(monthIndex: number) {
  await assertSession();
  const validIdx = z.number().int().min(1).max(60).parse(monthIndex);
  const { error } = await getDb().from("saving_entries").delete().eq("month_index", validIdx);
  if (error) throw new Error(error.message);
  revalidateAll("/tabungan");
}

// --- Rundown & PIC ---
function makeUniqueSlug(label: string, taken: Set<string>, fallback = "tab"): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || fallback;
  let slug = base;
  let n = 2;
  while (taken.has(slug)) {
    slug = `${base}-${n}`;
    n += 1;
  }
  return slug;
}

export async function createRundownTab(formData: FormData) {
  await assertSession();
  const label = z.string().trim().min(1, "Nama tab wajib diisi").max(60).parse(formData.get("label"));
  const isPic = formData.get("is_pic") === "on" || formData.get("is_pic") === "true";

  const db = getDb();
  const { data: existing, error: listErr } = await db.from("rundown_tabs").select("slug, sort_order");
  if (listErr) throw new Error(listErr.message);

  const taken = new Set((existing ?? []).map((r) => r.slug as string));
  const slug = makeUniqueSlug(label, taken, "acara");
  const maxSort = (existing ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order ?? 0)), 0);

  const { error } = await db.from("rundown_tabs").insert({
    slug,
    label,
    is_pic: isPic,
    sort_order: maxSort + 1,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/rundown");
}

export async function deleteRundownTab(slug: string) {
  await assertSession();
  const validSlug = z.string().trim().min(1).max(60).parse(slug);
  const db = getDb();
  const { error: itemsErr } = await db.from("rundown_items").delete().eq("event_type", validSlug);
  if (itemsErr) throw new Error(itemsErr.message);
  const { error: tabErr } = await db.from("rundown_tabs").delete().eq("slug", validSlug);
  if (tabErr) throw new Error(tabErr.message);
  revalidatePath("/rundown");
}

export async function renameRundownTab(formData: FormData) {
  await assertSession();
  const slug = z.string().trim().min(1).max(60).parse(formData.get("slug"));
  const label = z.string().trim().min(1, "Nama tab wajib diisi").max(60).parse(formData.get("label"));
  const { error } = await getDb().from("rundown_tabs").update({ label }).eq("slug", slug);
  if (error) throw new Error(error.message);
  revalidatePath("/rundown");
}

export async function saveRundownItem(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const parsed = z
    .object({
      event_type: z.string().trim().min(1).max(60),
      time_slot: text.optional().default(""),
      activity: text.min(1),
      pic: text.optional().default(""),
      phone: text.optional().default(""),
      notes: text.optional().default(""),
    })
    .parse({
      event_type: formData.get("event_type"),
      time_slot: formData.get("time_slot") || "",
      activity: formData.get("activity"),
      pic: formData.get("pic") || "",
      phone: formData.get("phone") || "",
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

export async function reorderRundownItems(orderedIds: number[]) {
  await reorderTableRows("rundown_items", orderedIds, ["/rundown"]);
}

// --- Notes (/catatan) ---
export async function createNoteSection(formData: FormData) {
  await assertSession();
  const label = z.string().trim().min(1, "Nama section wajib diisi").max(80).parse(formData.get("label"));
  const db = getDb();
  const { data: existing, error: listErr } = await db.from("note_sections").select("slug, sort_order");
  if (listErr) throw new Error(listErr.message);

  const taken = new Set((existing ?? []).map((r) => r.slug as string));
  const slug = makeUniqueSlug(label, taken, "bagian");
  const maxSort = (existing ?? []).reduce((m, r) => Math.max(m, Number(r.sort_order ?? 0)), 0);

  const { error } = await db.from("note_sections").insert({
    slug,
    label,
    sort_order: maxSort + 1,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function deleteNoteSection(slug: string) {
  await assertSession();
  const validSlug = z.string().trim().min(1).max(60).parse(slug);
  const db = getDb();
  const { error: itemsErr } = await db.from("note_items").delete().eq("section_slug", validSlug);
  if (itemsErr) throw new Error(itemsErr.message);
  const { error: secErr } = await db.from("note_sections").delete().eq("slug", validSlug);
  if (secErr) throw new Error(secErr.message);
  revalidatePath("/catatan");
}

export async function renameNoteSection(formData: FormData) {
  await assertSession();
  const slug = z.string().trim().min(1).max(60).parse(formData.get("slug"));
  const label = z.string().trim().min(1, "Nama section wajib diisi").max(80).parse(formData.get("label"));
  const { error } = await getDb().from("note_sections").update({ label }).eq("slug", slug);
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function reorderNoteSections(orderedSlugs: string[]) {
  await assertSession();
  const validSlugs = z.array(z.string().trim().min(1).max(60)).min(1).max(200).parse(orderedSlugs);
  const db = getDb();
  const results = await Promise.all(
    validSlugs.map((slug, idx) =>
      db.from("note_sections").update({ sort_order: idx + 1 }).eq("slug", slug)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  revalidatePath("/catatan");
}

export async function saveNoteItem(formData: FormData) {
  await assertSession();
  const idRaw = String(formData.get("id") ?? "").trim();
  const rawType = formData.get("note_type");
  const legacyChecklist = formData.get("is_checklist") === "on" || formData.get("is_checklist") === "true";
  const parsed = z
    .object({
      section_slug: z.string().trim().min(1).max(60),
      note_type: z.enum(["text", "checklist", "qna"]).default("text"),
      note_date: optDate,
      title: text.min(1),
      content: z.string().trim().max(4000).optional().default(""),
      done: z.boolean(),
      pinned: z.boolean(),
      phone: text.optional().default(""),
    })
    .parse({
      section_slug: formData.get("section_slug"),
      note_type: rawType || (legacyChecklist ? "checklist" : "text"),
      note_date: formData.get("note_date") ?? "",
      title: formData.get("title"),
      content: formData.get("content") || "",
      done: formData.get("done") === "on" || formData.get("done") === "true",
      pinned: formData.get("pinned") === "on" || formData.get("pinned") === "true",
      phone: formData.get("phone") || "",
    });
  const isChecklist = parsed.note_type === "checklist";
  const row = {
    section_slug: parsed.section_slug,
    note_type: parsed.note_type,
    note_date: parsed.note_date,
    title: parsed.title,
    content: parsed.content,
    is_checklist: isChecklist,
    done: isChecklist ? parsed.done : false,
    pinned: parsed.pinned,
    phone: parsed.phone,
    updated_at: new Date().toISOString(),
  };
  const db = getDb();
  const { error } = idRaw
    ? await db.from("note_items").update(row).eq("id", Number(idRaw))
    : await db.from("note_items").insert({ ...row, sort_order: 999 });
  if (error) {
    const missingCol =
      error.code === "PGRST204" ||
      error.code === "42703" ||
      error.message.includes("note_type") ||
      error.message.includes("note_date");
    if (missingCol) {
      if (row.note_type === "qna" || row.note_date !== null) {
        throw new Error(
          "Jalankan migrasi supabase/migrations/0008_note_types_and_dates.sql di Supabase SQL Editor untuk menyimpan tipe Q&A atau tanggal."
        );
      }
      const legacyRow = {
        section_slug: row.section_slug,
        title: row.title,
        content: row.content,
        is_checklist: row.is_checklist,
        done: row.done,
        pinned: row.pinned,
        phone: row.phone,
        updated_at: row.updated_at,
      };
      const { error: legacyErr } = idRaw
        ? await db.from("note_items").update(legacyRow).eq("id", Number(idRaw))
        : await db.from("note_items").insert({ ...legacyRow, sort_order: 999 });
      if (legacyErr) throw new Error(legacyErr.message);
      revalidatePath("/catatan");
      return;
    }
    throw new Error(error.message);
  }
  revalidatePath("/catatan");
}

export async function answerNoteQuestion(id: number, answer: string) {
  await assertSession();
  const validId = z.number().int().positive().parse(id);
  const validAnswer = z.string().trim().max(4000).parse(answer);
  const { error } = await getDb()
    .from("note_items")
    .update({ content: validAnswer, updated_at: new Date().toISOString() })
    .eq("id", validId);
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function toggleNoteDone(id: number, done: boolean) {
  await assertSession();
  const { error } = await getDb()
    .from("note_items")
    .update({ is_checklist: true, done, updated_at: new Date().toISOString() })
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function toggleNotePinned(id: number, pinned: boolean) {
  await assertSession();
  const { error } = await getDb()
    .from("note_items")
    .update({ pinned, updated_at: new Date().toISOString() })
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function deleteNoteItem(id: number) {
  await assertSession();
  const { error } = await getDb().from("note_items").delete().eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function deleteNoteItems(ids: number[]) {
  await assertSession();
  const validIds = z.array(z.number().int().positive()).min(1).max(500).parse(ids);
  const { error } = await getDb().from("note_items").delete().in("id", validIds);
  if (error) throw new Error(error.message);
  revalidatePath("/catatan");
}

export async function reorderNoteItems(orderedIds: number[]) {
  await reorderTableRows("note_items", orderedIds, ["/catatan"]);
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

// --- Digital Invitation CMS & Wishes Moderation ---
const longText = z.string().trim().max(4000);
const shortText = z.string().trim().max(300);

const invitationEventSchema = z.object({
  id: shortText.min(1),
  title_id: shortText.min(1),
  title_en: shortText.default(""),
  date_label: shortText.default(""),
  time_label: shortText.default(""),
  venue_name: shortText.default(""),
  address: longText.default(""),
  maps_url: longText.default(""),
});

const invitationGallerySchema = z.object({
  url: longText.min(1),
  caption_id: shortText.default(""),
  caption_en: shortText.default(""),
  sort_order: z.coerce.number().int().min(0).default(0),
});

const invitationGiftSchema = z.object({
  id: shortText.min(1),
  kind: z.enum(["bank", "ewallet"]).default("bank"),
  provider_name: shortText.min(1),
  account_number: shortText.default(""),
  account_holder: shortText.default(""),
  qris_image_url: longText.default(""),
});

const invitationStorySchema = z.object({
  id: shortText.min(1),
  date_label: shortText.default(""),
  title_id: shortText.min(1),
  title_en: shortText.default(""),
  body_id: longText.default(""),
  body_en: longText.default(""),
});

function parseJsonField<T>(raw: FormDataEntryValue | null, schema: z.ZodType<T>, fallback: T): T {
  const s = String(raw ?? "").trim();
  if (!s) return fallback;
  return schema.parse(JSON.parse(s));
}

function collectAssetUrls(cfg: {
  cover_image_url: string;
  couple_image_url: string;
  partner_a_image_url: string;
  partner_b_image_url: string;
  video_url: string;
  bgm_url: string;
  gallery_images: Array<{ url: string }>;
  gift_accounts: Array<{ qris_image_url: string }>;
}): string[] {
  return [
    cfg.cover_image_url,
    cfg.couple_image_url,
    cfg.partner_a_image_url,
    cfg.partner_b_image_url,
    cfg.video_url,
    cfg.bgm_url,
    ...cfg.gallery_images.map((g) => g.url),
    ...cfg.gift_accounts.map((a) => a.qris_image_url),
  ].filter(Boolean);
}

export async function saveInvitationConfig(formData: FormData) {
  await assertSession();
  const prevConfig = await getInvitationConfig();

  const payload = {
    invitation_base_url: shortText.parse(formData.get("invitation_base_url") ?? "").replace(/\/+$/, ""),
    is_published: formData.get("is_published") === "true" || formData.get("is_published") === "on",
    enable_rsvp: formData.get("enable_rsvp") === "true" || formData.get("enable_rsvp") === "on",
    enable_wishes: formData.get("enable_wishes") === "true" || formData.get("enable_wishes") === "on",
    show_rsvp_status: formData.get("show_rsvp_status") === "true" || formData.get("show_rsvp_status") === "on",
    randomize_cover: formData.get("randomize_cover") === "true" || formData.get("randomize_cover") === "on",
    wedding_hashtag: (() => {
      const raw = shortText.parse(formData.get("wedding_hashtag") ?? "").replace(/\s+/g, "");
      if (!raw) return "";
      return raw.startsWith("#") ? raw : `#${raw}`;
    })(),
    rsvp_deadline: optDate.parse(String(formData.get("rsvp_deadline") ?? "")),
    rsvp_whatsapp: shortText.parse(formData.get("rsvp_whatsapp") ?? ""),
    hero_subtitle_id: shortText.parse(formData.get("hero_subtitle_id") ?? ""),
    hero_subtitle_en: shortText.parse(formData.get("hero_subtitle_en") ?? ""),
    opening_title_id: shortText.parse(formData.get("opening_title_id") ?? ""),
    opening_title_en: shortText.parse(formData.get("opening_title_en") ?? ""),
    opening_body_id: longText.parse(formData.get("opening_body_id") ?? ""),
    opening_body_en: longText.parse(formData.get("opening_body_en") ?? ""),
    sloka_sanskrit: longText.parse(formData.get("sloka_sanskrit") ?? ""),
    sloka_id: longText.parse(formData.get("sloka_id") ?? ""),
    sloka_en: longText.parse(formData.get("sloka_en") ?? ""),
    sloka_source: shortText.parse(formData.get("sloka_source") ?? ""),
    closing_message_id: longText.parse(formData.get("closing_message_id") ?? ""),
    closing_message_en: longText.parse(formData.get("closing_message_en") ?? ""),
    partner_a_full_name: shortText.parse(formData.get("partner_a_full_name") ?? ""),
    partner_a_child_order: shortText.parse(formData.get("partner_a_child_order") ?? ""),
    partner_a_father: shortText.parse(formData.get("partner_a_father") ?? ""),
    partner_a_mother: shortText.parse(formData.get("partner_a_mother") ?? ""),
    partner_a_parents: shortText.parse(formData.get("partner_a_parents") ?? ""),
    partner_a_origin: shortText.parse(formData.get("partner_a_origin") ?? ""),
    partner_a_instagram: shortText.parse(formData.get("partner_a_instagram") ?? ""),
    partner_b_full_name: shortText.parse(formData.get("partner_b_full_name") ?? ""),
    partner_b_child_order: shortText.parse(formData.get("partner_b_child_order") ?? ""),
    partner_b_father: shortText.parse(formData.get("partner_b_father") ?? ""),
    partner_b_mother: shortText.parse(formData.get("partner_b_mother") ?? ""),
    partner_b_parents: shortText.parse(formData.get("partner_b_parents") ?? ""),
    partner_b_origin: shortText.parse(formData.get("partner_b_origin") ?? ""),
    partner_b_instagram: shortText.parse(formData.get("partner_b_instagram") ?? ""),
    main_time_label: shortText.parse(formData.get("main_time_label") ?? ""),
    main_venue_name: shortText.parse(formData.get("main_venue_name") ?? ""),
    main_venue_address: longText.parse(formData.get("main_venue_address") ?? ""),
    main_maps_url: longText.parse(formData.get("main_maps_url") ?? ""),
    main_maps_embed_url: longText.parse(formData.get("main_maps_embed_url") ?? ""),
    events: parseJsonField(formData.get("events_json"), z.array(invitationEventSchema).max(12), []),
    gallery_images: parseJsonField(formData.get("gallery_images_json"), z.array(invitationGallerySchema).max(12), []),
    gift_accounts: parseJsonField(formData.get("gift_accounts_json"), z.array(invitationGiftSchema).max(12), []),
    stories: parseJsonField(formData.get("stories_json"), z.array(invitationStorySchema).max(20), []),
    gift_address: longText.parse(formData.get("gift_address") ?? ""),
    cover_image_url: longText.parse(formData.get("cover_image_url") ?? ""),
    couple_image_url: longText.parse(formData.get("couple_image_url") ?? ""),
    partner_a_image_url: longText.parse(formData.get("partner_a_image_url") ?? ""),
    partner_b_image_url: longText.parse(formData.get("partner_b_image_url") ?? ""),
    video_url: longText.parse(formData.get("video_url") ?? ""),
    live_stream_url: longText.parse(formData.get("live_stream_url") ?? ""),
    bgm_url: longText.parse(formData.get("bgm_url") ?? ""),
  };

  const { error } = await getDb()
    .from("invitation_config")
    .upsert({ id: 1, ...payload, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw new Error(error.message);

  const nextUrls = new Set(collectAssetUrls(payload));
  const removedUrls = collectAssetUrls(prevConfig).filter((u) => !nextUrls.has(u));
  if (removedUrls.length > 0) {
    await deleteOrphanedInvitationAssets(removedUrls);
  }

  revalidateAll("/undangan", "/tamu");
  await triggerInvitationRevalidate(payload.invitation_base_url);
}

export async function toggleWishVisibility(id: number, isVisible: boolean) {
  await assertSession();
  const { error } = await getDb()
    .from("wishes")
    .update({ is_visible: Boolean(isVisible) })
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/undangan");
  await triggerInvitationRevalidate();
}

export async function deleteWish(id: number) {
  await assertSession();
  const { error } = await getDb()
    .from("wishes")
    .delete()
    .eq("id", z.number().int().positive().parse(id));
  if (error) throw new Error(error.message);
  revalidateAll("/undangan");
  await triggerInvitationRevalidate();
}
