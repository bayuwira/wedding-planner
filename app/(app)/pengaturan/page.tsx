import { SettingsClient } from "@/components/SettingsClient";
import { getSettings } from "@/lib/db";

export default async function PengaturanPage() {
  const settings = await getSettings();
  return <SettingsClient settings={settings} />;
}
