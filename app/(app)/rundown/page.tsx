import { RundownClient } from "@/components/RundownClient";
import { getRundown, getRundownTabs } from "@/lib/db";

export default async function RundownPage() {
  const [items, tabs] = await Promise.all([getRundown(), getRundownTabs()]);
  return <RundownClient items={items} tabs={tabs} />;
}
