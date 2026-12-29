import { NotesClient } from "@/components/NotesClient";
import { getNoteItems, getNoteSections } from "@/lib/db";

export default async function CatatanPage() {
  const [sections, items] = await Promise.all([getNoteSections(), getNoteItems()]);
  return <NotesClient sections={sections} items={items} />;
}
