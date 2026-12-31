import { InvitationCmsClient } from "@/components/InvitationCmsClient";
import { buildSignedPreviewUrl } from "@/lib/auth";
import { getInvitationConfig, getSettings, getWishes } from "@/lib/db";

export default async function UndanganPage() {
  const [config, settings, wishes] = await Promise.all([
    getInvitationConfig(),
    getSettings(),
    getWishes(),
  ]);
  const initialPreviewUrl = await buildSignedPreviewUrl(
    config.invitation_base_url,
    "Bapak Budi Santoso"
  );
  return (
    <InvitationCmsClient
      initialConfig={config}
      settings={settings}
      wishes={wishes}
      initialPreviewUrl={initialPreviewUrl}
    />
  );
}
