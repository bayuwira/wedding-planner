import { AppShell } from "@/components/AppShell";
import { requireSession } from "@/lib/auth";
import { getSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  const settings = await getSettings();
  return <AppShell coupleName={settings.couple_name}>{children}</AppShell>;
}
