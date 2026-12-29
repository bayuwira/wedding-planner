import { GuestsClient } from "@/components/GuestsClient";
import { getGuests } from "@/lib/db";

export default async function TamuPage() {
  const guests = await getGuests();
  return <GuestsClient guests={guests} />;
}
