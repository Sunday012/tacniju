"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, PencilLine } from "lucide-react"
import { toast } from "sonner"
import { updateLedgerNote } from "@/app/management/actions"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

export function EditableRecordNote({ ledgerId, initialNote, label = "note" }: { ledgerId: string; initialNote?: string | null; label?: string }) {
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(initialNote || "")
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function save() {
    startTransition(async () => {
      const result = await updateLedgerNote(ledgerId, note)
      if (!result.success) {
        toast.error(result.error || `Could not save ${label}.`)
        return
      }
      toast.success(`${label.charAt(0).toUpperCase()}${label.slice(1)} saved.`)
      setEditing(false)
      router.refresh()
    })
  }

  if (!editing) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-base text-slate-600">
          {note || `No ${label} added yet.`}
        </div>
        <Button type="button" variant="outline" onClick={() => setEditing(true)}>
          <PencilLine className="mr-2 h-4 w-4" />
          {note ? `Edit ${label}` : `Add ${label}`}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={5} placeholder={`Add ${label}...`} />
      <div className="flex gap-2">
        <Button type="button" onClick={save} disabled={pending}>{pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button>
        <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={pending}>Cancel</Button>
      </div>
    </div>
  )
}
