import { BudgetClient } from "@/components/BudgetClient";
import { getBudgetCategories, getBudgetItems, getBudgetPhases, getSettings, getVendorPayments } from "@/lib/db";

export default async function AnggaranPage() {
  const [items, phases, categories, settings, payments] = await Promise.all([
    getBudgetItems(),
    getBudgetPhases(),
    getBudgetCategories(),
    getSettings(),
    getVendorPayments(),
  ]);
  return (
    <BudgetClient
      items={items}
      phases={phases}
      categories={categories}
      adatOption={settings.adat_option}
      payments={payments}
    />
  );
}
