import { GuestsClient } from "@/components/GuestsClient";
import { getGuests, getInvitationConfig, getSettings } from "@/lib/db";

export default async function TamuPage() {
  const [guests, settings, invitationConfig] = await Promise.all([
    getGuests(),
    getSettings(),
    getInvitationConfig(),
  ]);
  return (
    <GuestsClient
      guests={guests}
      settings={settings}
      invitationBaseUrl={invitationConfig.invitation_base_url}
    />
  );
}
