import { PaymentsClient } from "@/components/PaymentsClient";
import { getVendorPayments } from "@/lib/db";

export default async function PembayaranPage() {
  const payments = await getVendorPayments();
  return <PaymentsClient payments={payments} />;
}
