import { SavingClient } from "@/components/SavingClient";
import { getSavingData, getSettings } from "@/lib/db";

export default async function TabunganPage() {
  const [settings, { sources, entries }] = await Promise.all([getSettings(), getSavingData()]);
  return <SavingClient settings={settings} sources={sources} entries={entries} />;
}
