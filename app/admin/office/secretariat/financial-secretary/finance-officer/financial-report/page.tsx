import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default function FinancialReportPage() {
  redirect("/admin/office/secretariat/financial-secretary/finance-officer/reports/events")
}
