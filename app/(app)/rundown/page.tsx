import { RundownClient } from "@/components/RundownClient";
import { getRundown } from "@/lib/db";

export default async function RundownPage() {
  const items = await getRundown();
  return <RundownClient items={items} />;
}
