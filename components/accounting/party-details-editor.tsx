"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, PencilLine } from "lucide-react"
import { toast } from "sonner"
import { updateAccountingPartyDetails } from "@/app/accounting/actions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Values = Record<"phone_number" | "email" | "address" | "rank" | "district" | "assembly" | "date_of_birth" | "department" | "sex" | "family" | "guardian_spouse_number" | "office_position", string>

const fields: Array<{ key: keyof Values; label: string; type?: string }> = [
  { key: "phone_number", label: "Phone" }, { key: "email", label: "Email", type: "email" },
  { key: "address", label: "Address" }, { key: "rank", label: "Rank" },
  { key: "district", label: "District" }, { key: "assembly", label: "Assembly" },
  { key: "date_of_birth", label: "Date of Birth", type: "date" }, { key: "department", label: "Department" },
  { key: "sex", label: "Gender" },
  { key: "family", label: "Family" }, { key: "guardian_spouse_number", label: "Guardian / Spouse Phone" },
  { key: "office_position", label: "Office Position" },
]

export function PartyDetailsEditor({ partyId, ledgerId, initialValues }: { partyId: string; ledgerId: string; initialValues: Partial<Values> }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Values>(() => Object.fromEntries(fields.map(field => [field.key, initialValues[field.key] || ""])) as Values)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function save() {
    startTransition(async () => {
      const result = await updateAccountingPartyDetails(partyId, ledgerId, values)
      if (!result.success) {
        toast.error(result.error || "Could not update party details.")
        return
      }
      toast.success("Party details updated.")
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button type="button" variant="outline"><PencilLine className="mr-2 h-4 w-4" />Add or edit details</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Party biography and contact details</DialogTitle></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(field => (
            <label key={field.key} className="grid gap-1.5"><Label>{field.label}</Label><Input type={field.type || "text"} value={values[field.key]} onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} /></label>
          ))}
        </div>
        <Button type="button" onClick={save} disabled={pending}>{pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save details</Button>
      </DialogContent>
    </Dialog>
  )
}
