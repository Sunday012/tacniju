"use server"

import { createClient } from "@/lib/server"
import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { isGuestProfile } from "@/lib/profile-kind"
import { getAccountingOrgId } from "@/lib/accounting-org"

async function getOrgId() {
  return getAccountingOrgId()
}

async function getOrCreatePartyGroup(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string) {
  // Reuse the earliest existing "Parties" group. Using limit(1) instead of
  // maybeSingle() avoids erroring when duplicates already exist (which would
  // otherwise cause a brand new "Parties" group to be inserted every sync).
  const { data: existing } = await supabase
    .from("account_groups")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", "Parties")
    .order("created_at", { ascending: true })
    .limit(1)

  if (existing && existing.length > 0) return existing[0].id as string

  const { data, error } = await supabase
    .from("account_groups")
    .insert({ org_id: orgId, name: "Parties", nature: "Asset", parent_id: null })
    .select("id")
    .single()

  if (error) throw error
  return data.id as string
}

async function getOrCreateAccountGroup(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  name: string,
  nature: "Asset" | "Liability" | "Income" | "Expense"
) {
  const { data: existing } = await supabase
    .from("account_groups")
    .select("id")
    .eq("org_id", orgId)
    .eq("name", name)
    .order("created_at", { ascending: true })
    .limit(1)

  if (existing && existing.length > 0) return existing[0].id as string

  const { data, error } = await supabase
    .from("account_groups")
    .insert({ org_id: orgId, name, nature, parent_id: null })
    .select("id")
    .single()

  if (error) throw error
  return data.id as string
}

export async function getOrCreateDefaultSalesLedger() {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const { data: existing } = await supabase
    .from("ledgers")
    .select("id")
    .eq("org_id", orgId)
    .ilike("name", "Sales%")
    .eq("active", true)
    .limit(1)
    .maybeSingle()

  if (existing?.id) return { ledgerId: existing.id as string }

  const groupId = await getOrCreateAccountGroup(supabase, orgId, "Income", "Income")
  const { data, error } = await supabase
    .from("ledgers")
    .insert({
      org_id: orgId,
      group_id: groupId,
      name: "Sales",
      opening_balance: 0,
      balance_type: "Cr",
      is_cash_bank: false,
      ledger_kind: "ledger",
      source_context: "accounting",
      active: true,
      description: "Default sales account",
    })
    .select("id")
    .single()

  if (error) throw error
  revalidatePath("/accounting")
  revalidatePath("/accounting/info")
  return { ledgerId: data.id as string }
}

export async function getAccountingParties() {
  const supabase = await createClient()
  const orgId = await getOrgId()
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, reservation_number, phone_number, rank, district, assembly, email, address, date_of_birth, department, sex, member_role, family, guardian_spouse_number, office_position")
    .order("full_name", { ascending: true })

  const memberProfiles = (profiles || [])
    .filter(profile => !isGuestProfile(profile))
  const profileLedgerIds = new Map<string, string>()

  if (memberProfiles.length > 0) {
    const { data: existingLedgers } = await supabase
      .from("ledgers")
      .select("id, source_profile_id")
      .eq("org_id", orgId)
      .eq("ledger_kind", "party")
      .not("source_profile_id", "is", null)

    for (const ledger of existingLedgers || []) {
      if (ledger.source_profile_id) profileLedgerIds.set(ledger.source_profile_id as string, ledger.id as string)
    }
    const existingProfileIds = new Set(profileLedgerIds.keys())
    const missingProfiles = memberProfiles.filter(profile => !existingProfileIds.has(profile.id))

    if (missingProfiles.length > 0) {
      const groupId = await getOrCreatePartyGroup(supabase, orgId)
      const { data: createdLedgers, error } = await supabase.from("ledgers").insert(
        missingProfiles.map(profile => ({
          org_id: orgId,
          group_id: groupId,
          name: profile.full_name || "Unnamed Member",
          opening_balance: 0,
          balance_type: "Dr",
          is_cash_bank: false,
          ledger_kind: "party",
          source_context: "admin",
          source_profile_id: profile.id,
          contact_person: profile.full_name || null,
          phone_number: profile.phone_number || null,
          description: profile.reservation_number ? `Profile party ${profile.reservation_number}` : "Profile party",
          active: true,
        }))
      ).select("id, source_profile_id")

      if (error) {
        console.error("Error auto-creating accounting parties:", error)
      } else {
        for (const ledger of createdLedgers || []) {
          if (ledger.source_profile_id) profileLedgerIds.set(ledger.source_profile_id as string, ledger.id as string)
        }
      }
    }
  }

  const { data: manualLedgers } = await supabase
    .from("ledgers")
    .select("id, name, phone_number, email, address, contact_person, custom_data")
    .eq("org_id", orgId)
    .eq("ledger_kind", "party")
    .is("source_profile_id", null)
    .eq("active", true)
    .order("name", { ascending: true })

  const manualParties = (manualLedgers || []).map(ledger => ({
    id: ledger.id as string,
    ledgerId: ledger.id as string,
    name: ledger.name as string,
    reservation_number: null,
    phone_number: (ledger.phone_number as string) || null,
    email: (ledger.email as string) || null,
    address: (ledger.address as string) || null,
    rank: (ledger.custom_data as any)?.rank || null,
    district: (ledger.custom_data as any)?.district || null,
    assembly: (ledger.custom_data as any)?.assembly || null,
    date_of_birth: (ledger.custom_data as any)?.date_of_birth || null,
    department: (ledger.custom_data as any)?.department || null,
    sex: (ledger.custom_data as any)?.sex || null,
    member_role: null,
    family: (ledger.custom_data as any)?.family || null,
    guardian_spouse_number: (ledger.custom_data as any)?.guardian_spouse_number || null,
    office_position: (ledger.custom_data as any)?.office_position || null,
  }))

  const memberParties = memberProfiles.map(profile => ({
    id: profile.id,
    ledgerId: profileLedgerIds.get(profile.id) || null,
    name: profile.full_name || "Unnamed Member",
    reservation_number: profile.reservation_number || null,
    phone_number: profile.phone_number || null,
    email: profile.email || null,
    address: profile.address || null,
    rank: profile.rank || null,
    district: profile.district || null,
    assembly: profile.assembly || null,
    date_of_birth: profile.date_of_birth || null,
    department: profile.department || null,
    sex: profile.sex || null,
    member_role: profile.member_role || null,
    family: profile.family || null,
    guardian_spouse_number: profile.guardian_spouse_number || null,
    office_position: profile.office_position || null,
  }))

  return [...memberParties, ...manualParties]
}

export async function updateAccountingPartyDetails(profileOrLedgerId: string, ledgerId: string, values: {
  phone_number?: string
  email?: string
  address?: string
  rank?: string
  district?: string
  assembly?: string
  date_of_birth?: string
  department?: string
  sex?: string
  family?: string
  guardian_spouse_number?: string
  office_position?: string
}) {
  const supabase = await createClient()
  const orgId = await getOrgId()
  const clean = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value?.trim() || null]))
  const { data: ledger } = await supabase.from("ledgers").select("source_profile_id").eq("id", ledgerId).eq("org_id", orgId).maybeSingle()

  if (ledger?.source_profile_id) {
    const { error } = await supabase.from("profiles").update(clean).eq("id", profileOrLedgerId)
    if (error) return { success: false, error: error.message }
  } else {
    const { error } = await supabase.from("ledgers").update({
      phone_number: clean.phone_number,
      email: clean.email,
      address: clean.address,
      custom_data: {
        rank: clean.rank,
        district: clean.district,
        assembly: clean.assembly,
        date_of_birth: clean.date_of_birth,
        department: clean.department,
        sex: clean.sex,
        family: clean.family,
        guardian_spouse_number: clean.guardian_spouse_number,
        office_position: clean.office_position,
      },
    }).eq("id", ledgerId).eq("org_id", orgId)
    if (error) return { success: false, error: error.message }
  }

  revalidatePath(`/accounting/info/party/${profileOrLedgerId}`)
  revalidatePath("/accounting/info/party")
  return { success: true }
}

export async function createAccountingParty(formData: FormData) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const name = String(formData.get("name") || "").trim()
  const phone = String(formData.get("phone") || "").trim()
  const address = String(formData.get("address") || "").trim()

  if (!name) return { error: "Party name is required." }

  const groupId = await getOrCreatePartyGroup(supabase, orgId)
  const { error } = await supabase.from("ledgers").insert({
    org_id: orgId,
    group_id: groupId,
    name,
    opening_balance: 0,
    balance_type: "Dr",
    is_cash_bank: false,
    ledger_kind: "party",
    source_context: "accounting",
    source_profile_id: null,
    contact_person: name,
    phone_number: phone || null,
    address: address || null,
    description: "Manually created party",
    active: true,
  })

  if (error) return { error: error.message }

  revalidatePath("/accounting/info/party")
  revalidatePath("/accounting/info")
  return { success: true }
}

export async function getOrCreateProfilePartyLedger(profileId: string) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, reservation_number, phone_number, rank, district, assembly, email")
    .eq("id", profileId)
    .maybeSingle()

  if (profileError) throw profileError
  if (!profile) throw new Error("Party profile not found.")
  if (isGuestProfile(profile)) throw new Error("Guests cannot be used as accounting parties.")

  const { data: existing } = await supabase
    .from("ledgers")
    .select("id")
    .eq("org_id", orgId)
    .eq("source_profile_id", profileId)
    .eq("ledger_kind", "party")
    .maybeSingle()

  if (existing?.id) return { ledgerId: existing.id as string }

  const groupId = await getOrCreatePartyGroup(supabase, orgId)
  const { data, error } = await supabase
    .from("ledgers")
    .insert({
      org_id: orgId,
      group_id: groupId,
      name: profile.full_name || "Unnamed Member",
      opening_balance: 0,
      balance_type: "Dr",
      is_cash_bank: false,
      ledger_kind: "party",
      source_context: "admin",
      source_profile_id: profileId,
      contact_person: profile.full_name || null,
      phone_number: profile.phone_number || null,
      description: profile.reservation_number ? `Profile party ${profile.reservation_number}` : "Profile party",
      active: true,
    })
    .select("id")
    .single()

  if (error) throw error
  revalidatePath("/accounting")
  revalidatePath("/accounting/info")
  revalidatePath("/accounting/info/party")
  return { ledgerId: data.id as string }
}

export type LedgerTransactionRow = {
  id: string
  date: string
  voucherId: string
  voucherNumber: string | null
  voucherType: string
  detailName: string
  detailLedgerId: string | null
  detailLedgerKind: "ledger" | "party" | "bank" | string | null
  detailSourceProfileId: string | null
  detailIsCashBank: boolean | null
  debitAmount: number
  creditAmount: number
}

async function fetchLedgerTransactions(ledgerIds: string[], startDate?: string, endDate?: string) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  if (ledgerIds.length === 0) return []

  let query = supabase
    .from("voucher_entries")
    .select(`
      id,
      debit_amount,
      credit_amount,
      ledger_id,
      vouchers!inner(
        id,
        org_id,
        date,
        voucher_no,
        voucher_type,
        voucher_entries(
          id,
          ledger_id,
          debit_amount,
          credit_amount,
          adjustment_reference,
          ledgers!voucher_entries_ledger_id_fkey(id, name, ledger_kind, source_profile_id, is_cash_bank)
        )
      )
    `)
    .in("ledger_id", ledgerIds)
    .eq("vouchers.org_id", orgId)
    .order("date", { referencedTable: "vouchers", ascending: false })

  if (startDate) query = query.gte("vouchers.date", startDate)
  if (endDate) query = query.lte("vouchers.date", endDate)

  const { data, error } = await query

  if (error) {
    console.error("Error fetching ledger transactions:", error)
    return []
  }

  return (data || []).map((entry: any) => {
    const amount = Math.max(Number(entry.debit_amount || 0), Number(entry.credit_amount || 0))
    const isDebit = Number(entry.debit_amount || 0) > 0
    const oppositeEntries = (entry.vouchers?.voucher_entries || [])
      .filter((other: any) => other.id !== entry.id && !ledgerIds.includes(other.ledger_id))
    const sameAmountOpposite = oppositeEntries.find((other: any) => (
      isDebit
        ? Number(other.credit_amount || 0) === amount
        : Number(other.debit_amount || 0) === amount
    ))
    const counterparty = sameAmountOpposite || oppositeEntries[0]
    const referenceName = counterparty?.adjustment_reference
    const counterpartyLedger = counterparty?.ledgers
    const ledgerName = counterpartyLedger?.name

    return {
      id: entry.id as string,
      date: entry.vouchers?.date as string,
      voucherId: entry.vouchers?.id as string,
      voucherNumber: (entry.vouchers?.voucher_no as string | null) || null,
      voucherType: (entry.vouchers?.voucher_type as string) || "Voucher",
      detailName: (referenceName || ledgerName || "Ledger") as string,
      detailLedgerId: (counterpartyLedger?.id as string | null) || (counterparty?.ledger_id as string | null) || null,
      detailLedgerKind: (counterpartyLedger?.ledger_kind as string | null) || null,
      detailSourceProfileId: (counterpartyLedger?.source_profile_id as string | null) || null,
      detailIsCashBank: typeof counterpartyLedger?.is_cash_bank === "boolean" ? counterpartyLedger.is_cash_bank : null,
      debitAmount: Number(entry.debit_amount || 0),
      creditAmount: Number(entry.credit_amount || 0),
    }
  }) as LedgerTransactionRow[]
}

export async function getLedgerTransactions(ledgerId: string, startDate?: string, endDate?: string) {
  return fetchLedgerTransactions([ledgerId], startDate, endDate)
}

export async function getTransactionsForLedgers(ledgerIds: string[], startDate?: string, endDate?: string) {
  return fetchLedgerTransactions(ledgerIds, startDate, endDate)
}

export async function getProfilePartyBalance(profileId: string) {
  const supabase = await createClient()
  const cookieStore = cookies()
  const orgId = cookieStore.get("active_org_id")?.value
  if (!orgId || !profileId) return null

  const { data: ledger, error: ledgerError } = await supabase
    .from("ledgers")
    .select("id, opening_balance, balance_type")
    .eq("org_id", orgId)
    .eq("source_profile_id", profileId)
    .eq("ledger_kind", "party")
    .maybeSingle()

  if (ledgerError || !ledger?.id) return null

  const { data: entries, error: entriesError } = await supabase
    .from("voucher_entries")
    .select(`
      debit_amount,
      credit_amount,
      vouchers!inner(org_id)
    `)
    .eq("ledger_id", ledger.id)
    .eq("vouchers.org_id", orgId)

  if (entriesError) return null

  const opening = Number(ledger.opening_balance || 0) * (ledger.balance_type === "Cr" ? -1 : 1)
  const movement = (entries || []).reduce((sum: number, entry: any) => {
    return sum + Number(entry.debit_amount || 0) - Number(entry.credit_amount || 0)
  }, 0)

  return opening + movement
}

export type AccountingProgram = {
  id: string
  name: string
  amount_to_contribute: number
  description: string | null
  active: boolean
  created_at: string
  voucher_count?: number
  voucher_total?: number
}

export type AccountingProgramVoucher = {
  id: string
  date: string
  voucher_no: string | null
  voucher_type: string
  narration: string | null
  total_debit: number
  total_credit: number
  total_amount: number
}

function getVoucherTotal(voucher: any) {
  const totalDebit = (voucher.voucher_entries || []).reduce(
    (sum: number, entry: any) => sum + Number(entry.debit_amount || 0),
    0
  )
  const totalCredit = (voucher.voucher_entries || []).reduce(
    (sum: number, entry: any) => sum + Number(entry.credit_amount || 0),
    0
  )

  return {
    total_debit: totalDebit,
    total_credit: totalCredit,
    total_amount: Math.max(totalDebit, totalCredit),
  }
}

export async function getAccountingPrograms() {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const { data, error } = await supabase
    .from("accounting_programs")
    .select("*")
    .eq("org_id", orgId)
    .order("name", { ascending: true })

  if (error) {
    console.error("Error fetching accounting programs:", error)
    return []
  }

  const programs = (data || []) as AccountingProgram[]
  const programIds = programs.map(program => program.id)

  if (programIds.length === 0) return programs

  const { data: vouchers, error: vouchersError } = await supabase
    .from("vouchers")
    .select(`
      id,
      reference,
      voucher_entries (
        debit_amount,
        credit_amount
      )
    `)
    .eq("org_id", orgId)
    .in("reference", programIds)

  if (vouchersError) {
    console.error("Error fetching program voucher totals:", vouchersError)
    return programs
  }

  const summary = new Map<string, { count: number; total: number }>()
  for (const voucher of vouchers || []) {
    const reference = String(voucher.reference || "")
    const current = summary.get(reference) || { count: 0, total: 0 }
    const totals = getVoucherTotal(voucher)
    summary.set(reference, {
      count: current.count + 1,
      total: current.total + totals.total_amount,
    })
  }

  return programs.map(program => {
    const programSummary = summary.get(program.id)
    return {
      ...program,
      voucher_count: programSummary?.count || 0,
      voucher_total: programSummary?.total || 0,
    }
  })
}

export async function getVoucherProgramOptions() {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const [{ data: accountingPrograms, error: accountingError }, { data: events, error: eventsError }] = await Promise.all([
    supabase
      .from("accounting_programs")
      .select("id, name")
      .eq("org_id", orgId)
      .order("name", { ascending: true }),
    supabase
      .from("events")
      .select("id, name, event_date")
      .order("event_date", { ascending: false }),
  ])

  if (accountingError) console.error("Error fetching voucher accounting programs:", accountingError)
  if (eventsError) console.error("Error fetching voucher events:", eventsError)

  const eventNames = new Set((events || []).map(event => event.name.trim().toLowerCase()))
  const options = [
    ...(events || []).map(event => ({ id: event.id, name: event.name })),
    ...(accountingPrograms || [])
      .filter(program => !eventNames.has(program.name.trim().toLowerCase()))
      .map(program => ({ id: program.id, name: program.name })),
  ]

  return options
}

export async function getAccountingProgramWithVouchers(id: string) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const { data: program, error: programError } = await supabase
    .from("accounting_programs")
    .select("*")
    .eq("id", id)
    .eq("org_id", orgId)
    .maybeSingle()

  if (programError) {
    console.error("Error fetching accounting program:", programError)
    return null
  }
  if (!program) return null

  const { data: vouchers, error: vouchersError } = await supabase
    .from("vouchers")
    .select(`
      id,
      date,
      voucher_no,
      voucher_type,
      narration,
      reference,
      voucher_entries (
        debit_amount,
        credit_amount
      )
    `)
    .eq("org_id", orgId)
    .eq("reference", id)
    .order("date", { ascending: false })

  if (vouchersError) {
    console.error("Error fetching program vouchers:", vouchersError)
    return {
      program: program as AccountingProgram,
      vouchers: [] as AccountingProgramVoucher[],
    }
  }

  const programVouchers = (vouchers || []).map((voucher: any) => ({
    id: voucher.id as string,
    date: voucher.date as string,
    voucher_no: (voucher.voucher_no as string | null) || null,
    voucher_type: (voucher.voucher_type as string) || "Voucher",
    narration: (voucher.narration as string | null) || null,
    ...getVoucherTotal(voucher),
  })) as AccountingProgramVoucher[]

  return {
    program: program as AccountingProgram,
    vouchers: programVouchers,
  }
}

export async function createAccountingProgram(formData: FormData) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const name = String(formData.get("name") || "").trim()
  const amount = Number(formData.get("amount") || 0)
  const description = String(formData.get("description") || "").trim()

  if (!name) return { error: "Program name is required." }
  if (amount < 0) return { error: "Amount cannot be negative." }

  const { error } = await supabase.from("accounting_programs").insert({
    org_id: orgId,
    name,
    amount_to_contribute: amount,
    description: description || null,
  })

  if (error) return { error: error.message }

  revalidatePath("/accounting/programs")
  revalidatePath("/accounting/programs/events")
  revalidatePath("/accounting/vouchers/payment")
  return { success: true }
}

export async function deleteAccountingProgram(id: string) {
  const supabase = await createClient()
  const orgId = await getOrgId()

  const { count, error: usageError } = await supabase
    .from("vouchers")
    .select("id", { count: "exact", head: true })
    .eq("org_id", orgId)
    .eq("reference", id)

  if (usageError) return { error: usageError.message }
  if ((count || 0) > 0) {
    return { error: "This program already has vouchers recorded under it." }
  }

  const { error } = await supabase
    .from("accounting_programs")
    .delete()
    .eq("id", id)
    .eq("org_id", orgId)

  if (error) return { error: error.message }

  revalidatePath("/accounting/programs")
  revalidatePath("/accounting/programs/events")
  revalidatePath("/accounting/vouchers/payment")
  return { success: true }
}
