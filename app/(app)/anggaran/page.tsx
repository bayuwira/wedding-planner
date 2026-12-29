import { BudgetClient } from "@/components/BudgetClient";
import { getBudgetItems, getSettings } from "@/lib/db";

export default async function AnggaranPage() {
  const [items, settings] = await Promise.all([getBudgetItems(), getSettings()]);
  return <BudgetClient items={items} adatOption={settings.adat_option} />;
}
