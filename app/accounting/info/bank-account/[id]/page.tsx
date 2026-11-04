import { notFound } from "next/navigation"
import { getAccountGroups, getLedgerBalances, getLedgers } from "@/app/management/actions"
import { getLedgerTransactions } from "@/app/accounting/actions"
import { InfoRecordProfile } from "@/components/accounting/info-record-profile"
import { getLedgerStatement } from "@/app/accounting/statements/actions"

export default async function BankAccountProfilePage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { start?: string; end?: string }
}) {
  const [groups, ledgers, balances] = await Promise.all([getAccountGroups(), getLedgers(), getLedgerBalances()])
  const account = ledgers.find(item => item.id === params.id && (item.ledger_kind === "bank" || item.is_cash_bank))

  if (!account) notFound()

  const group = groups.find(item => item.id === account.group_id)
  const currentYear = new Date().getFullYear()
  const startDate = searchParams.start || `${currentYear}-01-01`
  const endDate = searchParams.end || `${currentYear}-12-31`
  const [transactions, statement] = await Promise.all([
    getLedgerTransactions(account.id, startDate, endDate),
    getLedgerStatement(account.id, startDate, endDate),
  ])
  const currentBalance = balances[account.id]
  const signedBalance = currentBalance
    ? (currentBalance.type === "Cr" ? -currentBalance.amount : currentBalance.amount)
    : (account.balance_type === "Cr" ? -Number(account.opening_balance || 0) : Number(account.opening_balance || 0))
  const formattedBalance = `${signedBalance < 0 ? "-" : ""}NGN${Math.abs(signedBalance).toFixed(2)}`

  return (
    <InfoRecordProfile
      title={account.name}
      subtitle="Bank account profile"
      backHref="/accounting/info/bank-account"
      backLabel="Bank Accounts"
      metrics={[
        { label: "Actual Balance", value: formattedBalance },
        { label: "Account Number", value: account.account_number || "-" },
      ]}
      details={[
        {
          title: "Details",
          fields: [
            { label: "Bank Name", value: account.bank_name || "-" },
            { label: "Group", value: group?.name || "-" },
            { label: "Contact Person", value: account.contact_person || "-" },
            { label: "Phone", value: account.phone_number || "-" },
          ],
        },
        {
          title: "More Information",
          fields: [
            { label: "Balance Type", value: account.balance_type },
            { label: "Current Balance", value: formattedBalance },
            { label: "Description", value: account.description || "-" },
            { label: "Status", value: account.active ? "Active" : "Inactive" },
          ],
        },
      ]}
      transactionRows={transactions}
      transactionStartDate={startDate}
      transactionEndDate={endDate}
      comment={account.description || "No statement notes added for this bank account yet."}
      commentTabLabel="Statement"
      statementRows={statement.rows}
      editableNoteLedgerId={account.id}
      showStatement
      transactionDisplayMode="bank-daybook"
      deleteLedgerId={account.id}
      deleteLabel="Bank Account"
      adjustLedgerId={account.id}
      adjustLedgerName={account.name}
      adjustBalance={currentBalance}
      legacyOpeningAdjustment={{
        ledgerId: account.id,
        amount: Number(account.opening_balance || 0),
        type: account.balance_type,
      }}
    />
  )
}
