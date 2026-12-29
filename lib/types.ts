export type BudgetPhase = "prewedding" | "adat" | "resepsi";
export type OptionGroup = "all" | "paket" | "detail";
export type PaymentStatus = "belum" | "dp" | "lunas";
export type RsvpStatus = "belum" | "hadir" | "tidak";
export type EventType = "ngidih" | "hari_h" | "pic";
export type AdatOption = "paket" | "detail";

export interface Settings {
  id: number;
  couple_name: string;
  wedding_date: string;
  location: string;
  adat_option: AdatOption;
  saving_target: number;
  saving_initial: number;
  saving_start_month: string;
  saving_duration_months: number;
  partner_a_name: string;
  partner_b_name: string;
}

export interface BudgetItem {
  id: number;
  phase: BudgetPhase;
  option_group: OptionGroup;
  section: string;
  name: string;
  unit_price: number;
  qty: number;
  estimated_amount: number;
  actual_amount: number;
  status: PaymentStatus;
  notes: string;
  sort_order: number;
}

export interface VendorPayment {
  id: number;
  vendor_name: string;
  category: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  status: PaymentStatus;
  deadline: string | null;
  account_note: string;
  sort_order: number;
}

export interface Guest {
  id: number;
  name: string;
  phone: string;
  group_name: string;
  address: string;
  invited: boolean;
  rsvp_status: RsvpStatus;
  pax: number;
  notes: string;
}

export interface ChecklistItem {
  id: number;
  timeframe: string;
  title: string;
  done: boolean;
  notes: string;
  sort_order: number;
}

export interface SavingSource {
  id: number;
  name: string;
  partner_a_amount: number;
  partner_b_amount: number;
  notes: string;
  sort_order: number;
}

export interface SavingEntry {
  id: number;
  month_index: number;
  month_label: string;
  year: number;
  actual_amount: number;
  notes: string;
}

export interface RundownItem {
  id: number;
  event_type: EventType;
  time_slot: string;
  activity: string;
  pic: string;
  notes: string;
  sort_order: number;
}

export interface Vendor {
  id: number;
  category: string;
  name: string;
  phone: string;
  instagram: string;
  notes: string;
  sort_order: number;
}
