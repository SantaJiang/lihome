import { catalogCards, architectureCards } from '../core/asset-library'
import type { PreviewAsset } from '../scene3d/library-preview'

const cache = new Map<string, string>()
const maxPreviews = 384
const maxPreviewBytes = 24 * 1024 * 1024
let previewBytes = 0

function previewFromCache(key: string) {
  const url = cache.get(key)
  if (!url) return
  cache.delete(key)
  cache.set(key, url)
  return url
}

function cachePreview(key: string, url: string) {
  previewBytes += (url.length - (cache.get(key)?.length ?? 0)) * 2
  cache.delete(key)
  cache.set(key, url)
  while (cache.size > maxPreviews || previewBytes > maxPreviewBytes) {
    const [oldest, content] = cache.entries().next().value!
    cache.delete(oldest)
    previewBytes -= content.length * 2
  }
}
let observer: IntersectionObserver | undefined
let frame = 0
let generation = 0
let engine: Promise<typeof import('../scene3d/library-preview')> | undefined

function previewKey(asset: PreviewAsset) {
  return (Array.isArray(asset) ? catalogCards.get(asset) : architectureCards.get(asset.key))?.ref ?? JSON.stringify(asset)
}

export function showLibraryPreviews(container: HTMLElement, assetFor: (card: HTMLElement) => PreviewAsset | undefined) {
  observer?.disconnect()
  cancelAnimationFrame(frame)
  const queue = new Set<HTMLElement>()
  const cards = new Map<HTMLElement, { asset: PreviewAsset; fallback: SVGSVGElement; image?: HTMLImageElement }>()
  const version = ++generation

  function paint(card: HTMLElement, url: string){
    const state = cards.get(card)!
    const image = document.createElement('img')
    state.image = image
    image.className = 'lib-preview'
    image.alt = ''
    image.draggable = false
    image.onload = () => {
      if (version === generation && cards.get(card) === state && state.image === image) state.fallback.replaceWith(image)
    }
    image.onerror = () => {
      if (state.image === image) state.image = undefined
    }
    image.src = url
  }

  async function draw(){
    const card = queue.values().next().value
    if (!card) {
      frame = 0
      return
    }
    queue.delete(card)
    const state = cards.get(card)
    try {
      if (state && !state.image){
        const key = previewKey(state.asset)
        const cached = previewFromCache(key)
        if (cached) paint(card,cached)
        else {
          const { renderLibraryPreview } = await (engine ??= import('../scene3d/library-preview'))
          if (version === generation && cards.get(card) === state){
            const url = await renderLibraryPreview(state.asset)
            cachePreview(key,url)
            if (version === generation && cards.get(card) === state) paint(card,url)
          }
        }
      }
    } catch {
      // The SVG remains available and scrolling back can retry the preview.
    }
    if (version === generation) frame = queue.size ? requestAnimationFrame(draw) : 0
  }

  frame = 0
  observer = new IntersectionObserver(entries => {
    if (version !== generation) return
    for (const entry of entries){
      const card = entry.target as HTMLElement
      if (entry.isIntersecting) {
        if (cards.has(card)) continue
        const asset = assetFor(card)
        const fallback = card.querySelector('svg')
        if (!asset || !fallback) continue
        cards.set(card,{asset,fallback})
        queue.add(card)
      } else {
        queue.delete(card)
        const state = cards.get(card)
        state?.image?.replaceWith(state.fallback)
        cards.delete(card)
      }
    }
    if (queue.size && !frame) frame = requestAnimationFrame(draw)
  }, { root:container, rootMargin:'120px 0px' })

  // Leave the SVG cards available immediately after input. Register preview
  // observers when the main thread is idle and resolve models on intersection.
  requestIdleCallback(() => {
    if (version !== generation) return
    for (const card of container.querySelectorAll<HTMLElement>('.item, .arch-item')) observer?.observe(card)
  }, {timeout:120})
}
