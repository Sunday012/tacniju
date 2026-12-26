"use client"

import { useRef, useState, type FormEvent } from "react"
import { Plus, Save, Trash2 } from "lucide-react"

type Category = { id: string; name: string; is_active: boolean }
type Owner = { id: string; full_name: string | null; reservation_number: string | null }
type Scene = { key: number; category_id: string; body: string }
type Dream = { dream_date: string; title: string; profile_id: string; body: string; category_id: string | null; scenes?: Array<{ category_id: string | null; body: string }> }

export default function DreamRecordEditor({ dream, owners, categories, action }: { dream: Dream; owners: Owner[]; categories: Category[]; action: (formData: FormData) => Promise<{ error: string }> }) {
  const [scenes, setScenes] = useState<Scene[]>(() => (dream.scenes?.length ? dream.scenes : [dream])
    .map((scene, index) => ({ key: index, category_id: scene.category_id ?? "", body: scene.body })))
  const nextSceneKey = useRef(scenes.length)
  const [focusedScene, setFocusedScene] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const updateScene = (key: number, field: "category_id" | "body", value: string) => setScenes(current => current.map(scene => scene.key === key ? { ...scene, [field]: value } : scene))

  function addScene() {
    const key = nextSceneKey.current++
    setScenes(current => [...current, { key, category_id: "", body: "" }])
    setFocusedScene(key)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const formData = new FormData(event.currentTarget)
    setSaveError(null)
    setSaving(true)
    try {
      const result = await action(formData)
      setSaveError(result?.error ?? null)
    } catch {
      setSaveError("The dream could not be saved. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={handleSubmit} className="min-w-0 space-y-6">
    <input type="hidden" name="scenes" value={JSON.stringify(scenes.map(({ category_id, body }) => ({ category_id, body })))} />
    <section className="grid gap-5 border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid gap-2 text-sm font-bold text-slate-800">Date<input name="dream_date" type="date" defaultValue={dream.dream_date} required className="h-11 rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500" /></label>
      <label className="grid gap-2 text-sm font-bold text-slate-800">Name or Reservation Number<select name="profile_id" defaultValue={dream.profile_id} required className="h-11 rounded-xl border border-slate-200 bg-white px-3 outline-none focus:border-indigo-500">{owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.full_name || "Unnamed member"}{owner.reservation_number ? ` (${owner.reservation_number})` : ""}</option>)}</select></label>
      <label className="grid gap-2 text-sm font-bold text-slate-800 sm:col-span-2 lg:col-span-1">Dream Title<input name="title" defaultValue={dream.title} required className="h-11 rounded-xl border border-slate-200 px-3 outline-none focus:border-indigo-500" /></label>
    </section>
    <section className="overflow-hidden border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
        <h2 className="text-xl font-black text-slate-950">Dream Scenes</h2>
        <button type="button" disabled={saving} onClick={addScene} className="inline-flex h-10 items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 text-sm font-black text-indigo-700 hover:bg-indigo-50 disabled:opacity-60">
          <Plus className="h-4 w-4" />Add Scene
        </button>
      </div>
      {scenes.map((scene, index) => (
        <div key={scene.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-slate-200 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
          <label className="grid content-start gap-2 text-sm font-bold text-slate-800">
            Category for Scene {index + 1}
            <select disabled={saving} value={scene.category_id} onChange={event => updateScene(scene.key, "category_id", event.target.value)} className="h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 outline-none focus:border-indigo-500">
              <option value="">No category</option>
              {categories.map(category => <option key={category.id} value={category.id}>{category.name}{category.is_active ? "" : " (hidden)"}</option>)}
            </select>
          </label>
          <label className="col-span-2 row-start-2 grid gap-2 text-sm font-bold text-slate-800 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            Scene {index + 1}
            <textarea autoFocus={scene.key === focusedScene} disabled={saving} value={scene.body} onChange={event => updateScene(scene.key, "body", event.target.value)} rows={4} className="min-h-24 min-w-0 resize-y rounded-xl border border-slate-200 px-3 py-2 font-normal leading-6 outline-none focus:border-indigo-500" />
          </label>
          <button type="button" disabled={saving || scenes.length === 1} onClick={() => setScenes(current => current.filter(item => item.key !== scene.key))} aria-label={`Remove scene ${index + 1}`} className="mt-6 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
        {saveError && <p role="alert" className="mr-auto text-sm font-semibold text-rose-700">{saveError}</p>}
        <button type="submit" disabled={saving} className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-black text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60">
          <Save className="h-4 w-4" />{saving ? "Saving…" : "Save Dream Record"}
        </button>
      </div>
    </section>
  </form>
}
