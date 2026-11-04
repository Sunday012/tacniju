"use server"

import { revalidatePath } from "next/cache"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { getAccountingOrgId } from "@/lib/accounting-org"
import { getAdminOfficeAccess, getCurrentAccessProfile } from "@/lib/access"

const reportBase = "/admin/office/secretariat/financial-secretary/finance-officer/reports"

export async function createManualOutstandingEntry(values: { eventId: string; kind: "debtor" | "creditor"; partyName: string; amount: number; note?: string }) {
  const { user, profile } = await getCurrentAccessProfile()
  const orgId = await getAccountingOrgId()
  if (!user) return { success: false, error: "You must be signed in." }
  const access = await getAdminOfficeAccess(profile)
  if (!access.canEnterAdmin) return { success: false, error: "Finance or admin access is required." }
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) return { success: false, error: "Server configuration is incomplete." }
  const supabase = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey)
  if (!values.eventId || !values.partyName.trim()) return { success: false, error: "Event and party name are required." }
  if (!Number.isFinite(values.amount) || values.amount <= 0) return { success: false, error: "Enter an amount greater than zero." }

  const { error } = await supabase.from("program_outstanding_entries").insert({
    org_id: orgId,
    event_id: values.eventId,
    kind: values.kind,
    party_name: values.partyName.trim(),
    amount: values.amount,
    note: values.note?.trim() || null,
    created_by: user.id,
  })
  if (error) return { success: false, error: error.message }
  revalidatePath(`${reportBase}/${values.kind === "debtor" ? "debtors" : "creditors"}`)
  revalidatePath(`${reportBase}/events`)
  return { success: true }
}

export async function deleteManualOutstandingEntry(id: string) {
  const { user, profile } = await getCurrentAccessProfile()
  if (!user) return { success: false, error: "You must be signed in." }
  const access = await getAdminOfficeAccess(profile)
  if (!access.canEnterAdmin) return { success: false, error: "Finance or admin access is required." }
  const orgId = await getAccountingOrgId()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) return { success: false, error: "Server configuration is incomplete." }
  const supabase = createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey)
  const { error } = await supabase.from("program_outstanding_entries").delete().eq("id", id).eq("org_id", orgId)
  if (error) return { success: false, error: error.message }
  revalidatePath(reportBase, "layout")
  return { success: true }
}
