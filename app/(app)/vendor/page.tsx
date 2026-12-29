import { VendorsClient } from "@/components/VendorsClient";
import { getVendors } from "@/lib/db";

export default async function VendorPage() {
  const vendors = await getVendors();
  return <VendorsClient vendors={vendors} />;
}
