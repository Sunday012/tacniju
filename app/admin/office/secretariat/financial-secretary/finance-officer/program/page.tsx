import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default function FinanceOfficerProgramPage() {
  redirect("/admin/office/secretariat/financial-secretary/finance-officer/reports")
}
