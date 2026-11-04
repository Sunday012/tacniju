"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Building2, FilePlus2, MessageSquareText, Search, Trash2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent } from "@/components/ui/card"
import { CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { LedgerTransactionRow } from "@/app/accounting/actions"
import { deleteLedger, resetLedgerOpeningBalance, type LedgerBalance } from "@/app/management/actions"
import { deleteVoucher } from "@/app/vouchers/actions"
import { AdjustBalanceDialog } from "@/components/accounting/adjust-balance-dialog"
import { EditableRecordNote } from "@/components/accounting/editable-record-note"
import type { StatementRow } from "@/app/accounting/statements/actions"
import { toast } from "sonner"
import { useMemo, useState } from "react"

type Metric = {
  label: string
  value: string
}

type Field = {
  label: string
  value: string
}

type DetailSection = {
  title: string
  fields: Field[]
}

type RelatedRecord = { id: string; name: string; href: string; description?: string }

type TransactionDisplayMode = "raw" | "bank-daybook" | "ledger-party"

type LegacyOpeningAdjustment = {
  ledgerId: string
  amount: number
  type: "Dr" | "Cr"
}

type VisibleTransactionRow = LedgerTransactionRow & {
  rowKind?: "voucher" | "legacy-opening-adjustment"
}

function formatIsoDate(dateValue: string) {
  const [year, month, day] = dateValue.split("-")
  if (!year || !month || !day) return dateValue
  return `${day}/${month}/${year}`
}

function getVoucherHref(voucherType: string, voucherId: string) {
  const slug = voucherType.toLowerCase()
  return `/accounting/vouchers/${slug}/${voucherId}`
}

function getTransactionDisplayAmounts(item: LedgerTransactionRow, mode: TransactionDisplayMode) {
  if (mode === "ledger-party" && item.voucherType === "Expense") {
    const amount = Math.max(item.debitAmount, item.creditAmount)
    return {
      debit: 0,
      credit: amount,
    }
  }

  if (mode === "raw" || mode === "ledger-party" || item.voucherType === "Contra") {
    return {
      debit: item.debitAmount,
      credit: item.creditAmount,
    }
  }

  const amount = Math.max(item.debitAmount, item.creditAmount)
  const bankDebitTypes = new Set(["Receipt", "Contra", "Income", "Program"])
  const bankCreditTypes = new Set(["Payment", "Sales", "Expense", "Purchase"])
  const isBankDebit = bankDebitTypes.has(item.voucherType)
  const isBankCredit = bankCreditTypes.has(item.voucherType)

  if (!isBankDebit && !isBankCredit) {
    return {
      debit: item.debitAmount,
      credit: item.creditAmount,
    }
  }

  const showDebit = mode === "bank-daybook" ? isBankDebit : isBankCredit
  return {
    debit: showDebit ? amount : 0,
    credit: showDebit ? 0 : amount,
  }
}

function getTransactionName(item: LedgerTransactionRow, displayAmounts: { debit: number; credit: number }) {
  if (item.detailName !== "Adjusted Balance") return item.detailName
  return `Adjusted Balance (${displayAmounts.debit > 0 ? "+" : "-"})`
}

function getTransactionDetailHref(item: LedgerTransactionRow) {
  if (!item.detailLedgerId) return null
  if (item.detailLedgerKind === "party") {
    return `/accounting/info/party/${item.detailSourceProfileId || item.detailLedgerId}`
  }
  if (item.detailLedgerKind === "bank" || item.detailIsCashBank) {
    return `/accounting/info/bank-account/${item.detailLedgerId}`
  }
  return `/accounting/info/ledger/${item.detailLedgerId}`
}

function makeLegacyOpeningRow(adjustment: LegacyOpeningAdjustment): VisibleTransactionRow | null {
  if (adjustment.amount <= 0) return null

  return {
    id: `legacy-opening-${adjustment.ledgerId}`,
    voucherId: "",
    voucherNumber: "-",
    voucherType: "Opening",
    detailName: `Previous Balance Adjustment (${adjustment.type === "Dr" ? "+" : "-"})`,
    date: "",
    detailLedgerId: null,
    detailLedgerKind: null,
    detailSourceProfileId: null,
    detailIsCashBank: null,
    debitAmount: adjustment.type === "Dr" ? adjustment.amount : 0,
    creditAmount: adjustment.type === "Cr" ? adjustment.amount : 0,
    rowKind: "legacy-opening-adjustment",
  }
}

export function InfoRecordProfile({
  title,
  subtitle,
  backHref,
  backLabel,
  metrics,
  details,
  transactionRows = [],
  transactionStartDate,
  transactionEndDate,
  comment,
  commentTabLabel = "Comments",
  transactionDisplayMode = "raw",
  deleteLedgerId,
  deleteLabel = "Record",
  adjustLedgerId,
  adjustLedgerName,
  adjustBalance,
  legacyOpeningAdjustment,
  relatedRecords = [],
  relatedRecordsTitle = "Linked Records",
  editableNoteLedgerId,
  statementRows = [],
  detailActions,
  showStatement = false,
}: {
  title: string
  subtitle?: string
  backHref: string
  backLabel: string
  metrics: Metric[]
  details: DetailSection[]
  transactionRows?: LedgerTransactionRow[]
  transactionStartDate?: string
  transactionEndDate?: string
  comment?: string
  commentTabLabel?: string
  transactionDisplayMode?: TransactionDisplayMode
  deleteLedgerId?: string
  deleteLabel?: string
  adjustLedgerId?: string
  adjustLedgerName?: string
  adjustBalance?: LedgerBalance | null
  legacyOpeningAdjustment?: LegacyOpeningAdjustment | null
  relatedRecords?: RelatedRecord[]
  relatedRecordsTitle?: string
  editableNoteLedgerId?: string
  statementRows?: StatementRow[]
  detailActions?: React.ReactNode
  showStatement?: boolean
}) {
  const router = useRouter()
  const [deletingVoucherId, setDeletingVoucherId] = useState<string | null>(null)
  const [transactionSearch, setTransactionSearch] = useState("")
  const currentYear = new Date().getFullYear()
  const startDate = transactionStartDate || `${currentYear}-01-01`
  const endDate = transactionEndDate || `${currentYear}-12-31`
  const transactionPeriod = `${formatIsoDate(startDate)} to ${formatIsoDate(endDate)}`
  const visibleTransactionRows = useMemo(() => {
    const query = transactionSearch.trim().toLowerCase()
    const legacyRow = legacyOpeningAdjustment ? makeLegacyOpeningRow(legacyOpeningAdjustment) : null
    const rows: VisibleTransactionRow[] = [...(legacyRow ? [legacyRow] : []), ...transactionRows]
    return rows
      .sort((a, b) => {
        if (a.rowKind === "legacy-opening-adjustment") return -1
        if (b.rowKind === "legacy-opening-adjustment") return 1
        const dateDiff = new Date(a.date).getTime() - new Date(b.date).getTime()
        if (dateDiff !== 0) return dateDiff
        return String(a.voucherNumber || "").localeCompare(String(b.voucherNumber || ""))
      })
      .filter(row => {
        if (!query) return true
        const displayAmounts = getTransactionDisplayAmounts(row, transactionDisplayMode)
        const searchable = [
          formatIsoDate(row.date),
          row.detailName,
          row.voucherType,
          row.voucherNumber || "",
          displayAmounts.debit.toFixed(2),
          displayAmounts.credit.toFixed(2),
        ].join(" ").toLowerCase()
        return searchable.includes(query)
      })
  }, [legacyOpeningAdjustment, transactionRows, transactionSearch, transactionDisplayMode])

  async function handleResetOpeningBalance(ledgerId: string) {
    if (!confirm("Undo this previous balance adjustment? This resets the stored opening balance to zero.")) return

    try {
      const result = await resetLedgerOpeningBalance(ledgerId)
      if (!result.success) {
        toast.error(result.error)
        return
      }
      toast.success("Previous balance adjustment undone")
      router.refresh()
    } catch (error: any) {
      toast.error(error?.message || "Failed to undo previous balance adjustment")
    }
  }

  async function handleDeleteVoucher(row: LedgerTransactionRow) {
    if (!confirm(`Delete ${row.voucherType} voucher ${row.voucherNumber || ""}? This removes it from every account it touches.`)) return

    setDeletingVoucherId(row.voucherId)
    try {
      await deleteVoucher(row.voucherId)
      toast.success("Voucher deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error?.message || "Failed to delete voucher")
    } finally {
      setDeletingVoucherId(null)
    }
  }

  async function handleDeleteRecord() {
    if (!deleteLedgerId) return
    if (!confirm(`Delete ${deleteLabel} "${title}"?`)) return

    const result = await deleteLedger(deleteLedgerId)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`${deleteLabel} deleted`)
    router.push(backHref)
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900">
      <div className="bg-[#ececff]">
        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 lg:px-8">
          <Link href={backHref} className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 transition hover:text-slate-950">
            <ArrowLeft className="h-5 w-5" />
            Back to {backLabel}
          </Link>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{title}</h1>
              {subtitle ? <p className="mt-1 text-sm text-slate-600">{subtitle}</p> : null}
            </div>
            {deleteLedgerId ? (
              <Button type="button" variant="outline" onClick={handleDeleteRecord} className="h-10 border-red-200 bg-red-50 px-3 text-red-600 hover:border-red-300 hover:bg-red-100 hover:text-red-700">
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </Button>
            ) : null}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {metrics.map(metric => (
              <div key={metric.label} className="border-l border-slate-500/50 pl-5">
                <p className="text-base font-medium text-slate-700">{metric.label}</p>
                <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">{metric.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <Tabs defaultValue="transactions" className="space-y-6">
          <TabsList className="h-auto w-full justify-start gap-8 rounded-none border-b border-slate-200 bg-transparent p-0 text-left">
            <TabsTrigger value="transactions" className="rounded-none border-b-2 border-transparent px-0 py-4 text-lg font-medium text-slate-500 shadow-none data-[state=active]:border-blue-500 data-[state=active]:bg-transparent data-[state=active]:text-blue-600 data-[state=active]:shadow-none">
              Transactions
            </TabsTrigger>
            <TabsTrigger value="details" className="rounded-none border-b-2 border-transparent px-0 py-4 text-lg font-medium text-slate-500 shadow-none data-[state=active]:border-blue-500 data-[state=active]:bg-transparent data-[state=active]:text-blue-600 data-[state=active]:shadow-none">
              Details
            </TabsTrigger>
            <TabsTrigger value="comments" className="rounded-none border-b-2 border-transparent px-0 py-4 text-lg font-medium text-slate-500 shadow-none data-[state=active]:border-blue-500 data-[state=active]:bg-transparent data-[state=active]:text-blue-600 data-[state=active]:shadow-none">
              {commentTabLabel}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-5">
            {detailActions ? <div className="flex justify-end">{detailActions}</div> : null}
            {details.map(section => (
              <Card key={section.title} className="rounded-[1.75rem] border-slate-200 bg-white shadow-sm">
                <CardContent className="p-6 sm:p-8">
                  <div className="mb-6 flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <h2 className="text-2xl font-semibold text-slate-900">{section.title}</h2>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {section.fields.map(field => (
                      <div key={field.label}>
                        <p className="text-sm font-medium uppercase tracking-wide text-slate-400">{field.label}</p>
                        <p className="mt-2 text-xl font-medium text-slate-800">{field.value}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
            {relatedRecords.length > 0 ? (
              <Card className="rounded-[1.75rem] border-slate-200 bg-white shadow-sm">
                <CardContent className="p-6 sm:p-8">
                  <h2 className="text-2xl font-semibold text-slate-900">{relatedRecordsTitle}</h2>
                  <div className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-200">
                    {relatedRecords.map(record => (
                      <Link key={record.id} href={record.href} className="block px-4 py-4 transition hover:bg-slate-50">
                        <p className="font-bold text-slate-900">{record.name}</p>
                        {record.description ? <p className="mt-1 text-sm text-slate-500">{record.description}</p> : null}
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </TabsContent>

          <TabsContent value="transactions">
            <Card className="overflow-hidden rounded-[1.75rem] border-slate-200 bg-white shadow-sm">
              <CardHeader className="border-b border-slate-200 pb-4">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <CardTitle className="text-2xl font-semibold text-slate-900">Transactions</CardTitle>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Link href="/accounting/vouchers" className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50">
                        <FilePlus2 className="h-4 w-4" />
                        Add Voucher
                      </Link>
                      {adjustLedgerId ? (
                        <AdjustBalanceDialog
                          ledgerId={adjustLedgerId}
                          ledgerName={adjustLedgerName || title}
                          balance={adjustBalance}
                        />
                      ) : null}
                      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Period</p>
                        <p className="mt-1 font-semibold text-slate-800">{transactionPeriod}</p>
                      </div>
                    </div>
                  </div>
                  <form className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="space-y-1.5">
                      <label htmlFor="start" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Start</label>
                      <Input id="start" name="start" type="date" defaultValue={startDate} className="w-full sm:w-[180px]" onChange={(event) => event.currentTarget.form?.requestSubmit()} />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="end" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">End</label>
                      <Input id="end" name="end" type="date" defaultValue={endDate} className="w-full sm:w-[180px]" onChange={(event) => event.currentTarget.form?.requestSubmit()} />
                    </div>
                  </form>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={transactionSearch}
                      onChange={event => setTransactionSearch(event.target.value)}
                      placeholder="Search transactions"
                      className="h-11 pl-9"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader className="bg-slate-50 [&_th]:px-5 [&_th]:py-3.5 [&_th]:text-[11px] [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-slate-600">
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="pl-8">VCH Type</TableHead>
                      <TableHead>VCH No.</TableHead>
                      <TableHead className="text-right">Money In</TableHead>
                      <TableHead className="text-right">Money Out</TableHead>
                      <TableHead className="w-12 text-right"><span className="sr-only">Delete</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100 [&_td]:px-5 [&_td]:py-3.5 [&_tr:hover]:bg-slate-50/60">
                    {visibleTransactionRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-8 text-center text-slate-500">
                          {transactionRows.length === 0 ? "No transactions recorded for this period." : "No transactions match your search."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleTransactionRows.map(item => {
                        const displayAmounts = getTransactionDisplayAmounts(item, transactionDisplayMode)
                        const transactionName = getTransactionName(item, displayAmounts)
                        const isLegacyOpening = item.rowKind === "legacy-opening-adjustment"
                        const detailHref = getTransactionDetailHref(item)
                        return (
                          <TableRow key={item.id} className="cursor-pointer">
                            <TableCell className="text-slate-500">{isLegacyOpening ? "Before vouchers" : formatIsoDate(item.date)}</TableCell>
                            <TableCell className="font-medium text-slate-800">
                              {detailHref ? (
                                <Link href={detailHref} className="block hover:text-indigo-700">
                                  {transactionName}
                                </Link>
                              ) : transactionName}
                            </TableCell>
                            <TableCell className="pl-8 text-slate-500">{item.voucherType}</TableCell>
                            <TableCell className="text-slate-500">
                              {isLegacyOpening ? "-" : (
                                <Link href={getVoucherHref(item.voucherType, item.voucherId)} className="hover:text-indigo-700">
                                  {item.voucherNumber || "-"}
                                </Link>
                              )}
                            </TableCell>
                            <TableCell className="text-right text-slate-700">
                              {displayAmounts.debit > 0 ? displayAmounts.debit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "-"}
                            </TableCell>
                            <TableCell className="text-right text-slate-700">
                              {displayAmounts.credit > 0 ? displayAmounts.credit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "-"}
                            </TableCell>
                            <TableCell className="text-right">
                              <button
                                type="button"
                                onClick={() => isLegacyOpening && legacyOpeningAdjustment ? handleResetOpeningBalance(legacyOpeningAdjustment.ledgerId) : handleDeleteVoucher(item)}
                                disabled={!isLegacyOpening && deletingVoucherId === item.voucherId}
                                title={isLegacyOpening ? "Undo previous balance adjustment" : `Delete ${item.voucherType} voucher ${item.voucherNumber || ""}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="comments">
            <Card className="rounded-[1.75rem] border-slate-200 bg-white shadow-sm">
              <CardContent className="p-6 sm:p-8">
                <div className="mb-6 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <MessageSquareText className="h-5 w-5" />
                  </div>
                  <h2 className="text-2xl font-semibold text-slate-900">{commentTabLabel}</h2>
                </div>
                {showStatement ? (
                  <div className="space-y-4">
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <Table className="min-w-[720px]">
                      <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Money In</TableHead><TableHead className="text-right">Money Out</TableHead><TableHead className="text-right">Balance</TableHead></TableRow></TableHeader>
                      <TableBody>{statementRows.length ? statementRows.map(row => <TableRow key={row.id}><TableCell>{formatIsoDate(row.date)}</TableCell><TableCell><Link href={getVoucherHref(row.voucherType, row.voucherId)} className="font-semibold hover:text-indigo-700">{row.particulars || row.narration || row.voucherNo}</Link><p className="text-xs text-slate-500">{row.voucherNo} · {row.voucherType}</p></TableCell><TableCell className="text-right font-mono">{row.debit ? row.debit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "-"}</TableCell><TableCell className="text-right font-mono">{row.credit ? row.credit.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "-"}</TableCell><TableCell className="text-right font-mono font-bold">{row.balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}</TableCell></TableRow>) : <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-500">No statement transactions for this period.</TableCell></TableRow>}</TableBody>
                    </Table>
                  </div>
                  {editableNoteLedgerId ? <EditableRecordNote ledgerId={editableNoteLedgerId} initialNote={comment} label="statement note" /> : null}
                  </div>
                ) : editableNoteLedgerId ? (
                  <EditableRecordNote ledgerId={editableNoteLedgerId} initialNote={comment} label={commentTabLabel === "Statement" ? "statement note" : "note"} />
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-base text-slate-600">{comment || "No comments added yet."}</div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
