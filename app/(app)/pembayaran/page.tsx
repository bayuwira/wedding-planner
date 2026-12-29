import { PaymentsClient } from "@/components/PaymentsClient";
import {
  getBudgetCategories,
  getBudgetItems,
  getBudgetPhases,
  getPaymentHistory,
  getSettings,
  getVendorPayments,
} from "@/lib/db";

export default async function PembayaranPage() {
  const [payments, budgetItems, budgetPhases, budgetCategories, settings, history] = await Promise.all([
    getVendorPayments(),
    getBudgetItems(),
    getBudgetPhases(),
    getBudgetCategories(),
    getSettings(),
    getPaymentHistory(),
  ]);
  return (
    <PaymentsClient
      payments={payments}
      budgetItems={budgetItems}
      budgetPhases={budgetPhases}
      budgetCategories={budgetCategories}
      adatOption={settings.adat_option}
      history={history}
    />
  );
}
