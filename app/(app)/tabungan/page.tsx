import { SavingClient } from "@/components/SavingClient";
import { summarizeBudget } from "@/lib/calc";
import { getBudgetItems, getBudgetPhases, getSavingData, getSettings } from "@/lib/db";

export default async function TabunganPage() {
  const [settings, { sources, entries }, budgetItems, budgetPhases] = await Promise.all([
    getSettings(),
    getSavingData(),
    getBudgetItems(),
    getBudgetPhases(),
  ]);
  const budgetEstimated = summarizeBudget(budgetItems, settings.adat_option, budgetPhases).totalEstimated;

  return (
    <SavingClient
      settings={settings}
      sources={sources}
      entries={entries}
      budgetEstimated={budgetEstimated}
      budgetItemCount={budgetItems.length}
    />
  );
}
