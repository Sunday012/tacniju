"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { createManualOutstandingEntry, deleteManualOutstandingEntry } from "@/app/accounting/programs/reports/actions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

export function ManualOutstandingEntryButton({ kind, events }: { kind: "debtor" | "creditor"; events: Array<{ id: string; name: string }> }) {
  const [open, setOpen] = useState(false)
  const [eventId, setEventId] = useState("")
  const [partyName, setPartyName] = useState("")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function save() {
    startTransition(async () => {
      const result = await createManualOutstandingEntry({ eventId, kind, partyName, amount: Number(amount), note })
      if (!result.success) {
        toast.error(result.error || "Could not save entry.")
        return
      }
      toast.success(`${kind === "debtor" ? "Debtor" : "Creditor"} added.`)
      setOpen(false); setPartyName(""); setAmount(""); setNote("")
      router.refresh()
    })
  }

  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button type="button"><Plus className="mr-2 h-4 w-4" />Add {kind}</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Add event {kind}</DialogTitle></DialogHeader><label className="grid gap-1.5"><Label>Event</Label><Select value={eventId} onValueChange={setEventId}><SelectTrigger><SelectValue placeholder="Select event" /></SelectTrigger><SelectContent>{events.map(event => <SelectItem key={event.id} value={event.id}>{event.name}</SelectItem>)}</SelectContent></Select></label><label className="grid gap-1.5"><Label>Party</Label><Input value={partyName} onChange={event => setPartyName(event.target.value)} /></label><label className="grid gap-1.5"><Label>Amount</Label><Input type="number" min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} /></label><label className="grid gap-1.5"><Label>Note</Label><Textarea value={note} onChange={event => setNote(event.target.value)} /></label><Button type="button" onClick={save} disabled={pending}>{pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button></DialogContent></Dialog>
}

export function DeleteManualOutstandingEntryButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  return <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => { if (!confirm("Delete this manual entry?")) return; startTransition(async () => { const result = await deleteManualOutstandingEntry(id); if (!result.success) { toast.error(result.error || "Could not delete entry."); return } router.refresh() }) }} className="text-red-600"><Trash2 className="h-4 w-4" /></Button>
}
