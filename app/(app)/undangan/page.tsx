import { InvitationCmsClient } from "@/components/InvitationCmsClient";
import { getInvitationConfig, getSettings, getWishes } from "@/lib/db";

export default async function UndanganPage() {
  const [config, settings, wishes] = await Promise.all([
    getInvitationConfig(),
    getSettings(),
    getWishes(),
  ]);
  return <InvitationCmsClient initialConfig={config} settings={settings} wishes={wishes} />;
}
