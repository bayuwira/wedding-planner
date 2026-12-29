import { ChecklistClient } from "@/components/ChecklistClient";
import { getChecklist } from "@/lib/db";

export default async function ChecklistPage() {
  const items = await getChecklist();
  return <ChecklistClient items={items} />;
}
