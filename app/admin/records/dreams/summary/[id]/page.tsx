import Link from "next/link"
import { notFound } from "next/navigation"
import { format, parseISO } from "date-fns"
import { ArrowLeft, CalendarDays, Pencil, UserRound } from "lucide-react"
import { getAdminDream } from "@/app/actions/dreams"
import { DeleteDreamButton } from "@/components/admin/dreams/DeleteDreamButton"
import { dreamSummaryHref } from "@/lib/dream-views"

export const dynamic = "force-dynamic"

export default async function AdminDreamDetailPage({ params, searchParams }: { params: { id: string }; searchParams: { scene?: string } }) {
  const { dream } = await getAdminDream(params.id)
  if (!dream) notFound()
  const selectedScene = searchParams.scene ? dream.scenes?.find(scene => scene.id === searchParams.scene) : undefined
  if (searchParams.scene && !selectedScene) notFound()
  const category = selectedScene ? selectedScene.category : dream.category

  return (
    <main className="w-full flex-1 p-5 sm:p-8 lg:p-10">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link href={selectedScene ? `/admin/records/dreams/summary/category/${selectedScene.category_id ?? "uncategorized"}` : "/admin/records/dreams/summary"} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-700 shadow-sm hover:bg-slate-50">
          <ArrowLeft className="h-4 w-4" />
          {selectedScene ? "Back to Topic" : "Back to Summary"}
        </Link>
        {selectedScene ? <Link href={dreamSummaryHref(dream.id)} className="text-sm font-bold text-indigo-700 hover:underline">View full dream</Link> : <div className="flex items-center gap-2">
          <Link href={`/admin/records/dreams/${dream.id}/edit`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-black text-white shadow-sm hover:bg-indigo-700">
            <Pencil className="h-4 w-4" />
            Edit Dream
          </Link>
          <DeleteDreamButton dreamId={dream.id} title={dream.title} />
        </div>}
      </div>

      <article className="rounded-lg border border-slate-200 bg-white/90 p-6 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.08)] sm:p-8">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {category?.name && <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{category.name}</span>}
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{selectedScene ? `Scene ${selectedScene.scene_order}` : "Dream Record"}</span>
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{dream.title}</h1>

        <div className="mt-5 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm font-bold text-slate-600 sm:grid-cols-2">
          <p className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            {format(parseISO(dream.dream_date), "MMMM d, yyyy")}
          </p>
          <p className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-indigo-600" />
            {dream.owner?.full_name || "Unnamed member"} {dream.owner?.reservation_number ? `(${dream.owner.reservation_number})` : ""}
          </p>
        </div>

        {selectedScene ? (
          <p className="mt-8 whitespace-pre-wrap text-base leading-8 text-slate-700">{selectedScene.body}</p>
        ) : dream.scenes && dream.scenes.length > 1 ? (
          <ol className="mt-8 space-y-6">
            {dream.scenes.map((scene) => (
              <li key={scene.id}>
                <h2 className="font-bold text-slate-900">Scene {scene.scene_order} · {scene.category?.name ?? "Uncategorized"}</h2>
                <p className="whitespace-pre-wrap text-base leading-8 text-slate-700">{scene.body}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-8 whitespace-pre-wrap text-base leading-8 text-slate-700">{dream.scenes?.[0]?.body ?? dream.body}</p>
        )}
      </article>
    </main>
  )
}
