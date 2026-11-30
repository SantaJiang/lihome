import { catalogCards, architectureCards } from '../core/asset-library'
import type { PreviewAsset } from '../scene3d/library-preview'

const cache = new Map<string, string>()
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
  const version = ++generation

  function paint(card: HTMLElement, url: string){
    const image = document.createElement('img')
    image.className = 'lib-preview'
    image.alt = ''
    image.draggable = false
    image.onload = () => {
      if (card.isConnected) card.querySelector('svg')?.replaceWith(image)
    }
    image.src = url
  }

  async function draw(){
    const card = queue.values().next().value
    if (!card){
      if (version === generation) frame = 0
      return
    }
    queue.delete(card)
    const asset = assetFor(card)
    try {
      if (card.isConnected && asset){
        const { renderLibraryPreview } = await (engine ??= import('../scene3d/library-preview'))
        if (card.isConnected){
          const key = previewKey(asset)
          const url = cache.get(key) ?? await renderLibraryPreview(asset)
          cache.set(key,url)
          paint(card,url)
          if (version === generation) observer?.unobserve(card)
        }
      }
    } catch {
      if (version === generation) observer?.unobserve(card)
    }
    if (version === generation) frame = queue.size ? requestAnimationFrame(draw) : 0
  }

  frame = 0
  observer = new IntersectionObserver(entries => {
    for (const entry of entries){
      const card = entry.target as HTMLElement
      if (entry.isIntersecting) queue.add(card)
      else queue.delete(card)
    }
    if (version === generation && queue.size && !frame) frame = requestAnimationFrame(draw)
  }, { root:container, rootMargin:'120px 0px' })

  for (const card of container.querySelectorAll<HTMLElement>('.item, .arch-item')){
    const asset = assetFor(card)
    if (!asset) continue
    const url = cache.get(previewKey(asset))
    if (url) paint(card,url)
    else observer.observe(card)
  }
}
