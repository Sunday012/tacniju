import type { DreamRecord } from "@/app/actions/dreams"

export function dreamScenes(dream: DreamRecord) {
  if (dream.scenes?.length) return dream.scenes

  return [{
    id: null,
    scene_order: 1,
    category_id: dream.category_id,
    category: dream.category,
    body: dream.body,
  }]
}

export function dreamSummaryHref(dreamId: string, sceneId?: string | null) {
  const path = `/admin/records/dreams/summary/${dreamId}`
  return sceneId ? `${path}?scene=${encodeURIComponent(sceneId)}` : path
}

export function matchesDreamSearch(dream: DreamRecord, query: string) {
  const searchText = [
    dream.owner?.full_name,
    dream.owner?.reservation_number,
    dream.title,
    dream.dream_date,
    ...dreamScenes(dream).flatMap(scene => [scene.body, scene.category?.name, scene.category?.description]),
  ].filter(Boolean).join(" ").toLowerCase()

  return query.trim().toLowerCase().split(/\s+/).every(word => searchText.includes(word))
}
