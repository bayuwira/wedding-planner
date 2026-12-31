export type BudgetPhase = string;
export type OptionGroup = "all" | "paket" | "detail";
export type PaymentStatus = "belum" | "dp" | "lunas";
export type RsvpStatus = "belum" | "hadir" | "tidak";
export type EventType = string;
export type AdatOption = "paket" | "detail";

export interface Settings {
  id: number;
  couple_name: string;
  wedding_date: string;
  location: string;
  adat_option: AdatOption;
  saving_target: number;
  saving_sync_budget?: boolean;
  saving_initial: number;
  saving_start_month: string;
  saving_duration_months: number;
  partner_a_name: string;
  partner_b_name: string;
  wa_invite_template?: string;
}

export interface BudgetPhaseRecord {
  slug: string;
  label: string;
  color: string;
  sort_order: number;
}

export interface BudgetCategoryRecord {
  id: number;
  phase: string;
  name: string;
  sort_order: number;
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
  included_in_id?: number | null;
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
  budget_item_id?: number | null;
  sort_order: number;
}

export interface PaymentHistoryRecord {
  id: number;
  vendor_payment_id: number;
  budget_item_id: number | null;
  amount: number;
  status_after: PaymentStatus;
  source: "pembayaran" | "anggaran";
  notes: string;
  paid_at: string;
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
  max_pax?: number;
  invite_code?: string | null;
  rsvp_updated_at?: string | null;
  notes: string;
}

export interface InvitationEvent {
  id: string;
  title_id: string;
  title_en: string;
  date_label: string;
  time_label: string;
  venue_name: string;
  address: string;
  maps_url: string;
}

export interface InvitationGalleryItem {
  url: string;
  caption_id: string;
  caption_en: string;
  sort_order: number;
}

export interface InvitationGiftAccount {
  id: string;
  kind: "bank" | "ewallet";
  provider_name: string;
  account_number: string;
  account_holder: string;
  qris_image_url: string;
}

export interface InvitationStoryItem {
  id: string;
  date_label: string;
  title_id: string;
  title_en: string;
  body_id: string;
  body_en: string;
}

export interface InvitationConfig {
  id: number;
  invitation_base_url: string;
  is_published: boolean;
  enable_rsvp: boolean;
  enable_wishes: boolean;
  show_rsvp_status: boolean;
  randomize_cover: boolean;
  wedding_hashtag: string;
  rsvp_deadline: string | null;
  rsvp_whatsapp: string;
  hero_subtitle_id: string;
  hero_subtitle_en: string;
  opening_title_id: string;
  opening_title_en: string;
  opening_body_id: string;
  opening_body_en: string;
  sloka_sanskrit: string;
  sloka_id: string;
  sloka_en: string;
  sloka_source: string;
  closing_message_id: string;
  closing_message_en: string;
  partner_a_full_name: string;
  partner_a_child_order: string;
  partner_a_father: string;
  partner_a_mother: string;
  partner_a_parents: string;
  partner_a_origin: string;
  partner_a_instagram: string;
  partner_b_full_name: string;
  partner_b_child_order: string;
  partner_b_father: string;
  partner_b_mother: string;
  partner_b_parents: string;
  partner_b_origin: string;
  partner_b_instagram: string;
  main_time_label: string;
  main_venue_name: string;
  main_venue_address: string;
  main_maps_url: string;
  main_maps_embed_url: string;
  events: InvitationEvent[];
  gallery_images: InvitationGalleryItem[];
  gift_accounts: InvitationGiftAccount[];
  stories: InvitationStoryItem[];
  gift_address: string;
  cover_image_url: string;
  couple_image_url: string;
  partner_a_image_url: string;
  partner_b_image_url: string;
  video_url: string;
  live_stream_url: string;
  bgm_url: string;
}

export interface WishRecord {
  id: number;
  guest_id: number | null;
  sender_name: string;
  message: string;
  attendance_snapshot: "hadir" | "tidak" | null;
  is_visible: boolean;
  created_at: string;
}

export interface ChecklistItem {
  id: number;
  timeframe: string;
  title: string;
  done: boolean;
  notes: string;
  sort_order: number;
}

export type SavingFrequency = "monthly" | "once";

export interface SavingSource {
  id: number;
  name: string;
  frequency: SavingFrequency;
  target_month_index?: number | null;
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

export interface RundownTabRecord {
  slug: string;
  label: string;
  is_pic: boolean;
  sort_order: number;
}

export interface RundownItem {
  id: number;
  event_type: EventType;
  time_slot: string;
  activity: string;
  pic: string;
  phone?: string;
  notes: string;
  sort_order: number;
}

export interface NoteSectionRecord {
  slug: string;
  label: string;
  sort_order: number;
}

export type NoteType = "text" | "checklist" | "qna";

export interface NoteItem {
  id: number;
  section_slug: string;
  note_type: NoteType;
  note_date?: string | null;
  title: string;
  content: string;
  is_checklist: boolean;
  done: boolean;
  pinned: boolean;
  phone: string;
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
