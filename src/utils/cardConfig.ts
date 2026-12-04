import type { CardProject, FabricDocument, Orientation } from '../types'

export const DPI = 300
export const BLEED_MM = 2
export const SAFE_MM = 3
export const MAX_PROJECT_BYTES = 50 * 1024 * 1024
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024

/** Design grid is independent of printer page size. */
export function getCardConfig(orientation: Orientation) {
  const portrait = orientation === 'portrait'
  const widthMm = portrait ? 53.98 : 85.6
  const heightMm = portrait ? 85.6 : 53.98
  const width = portrait ? 648 : 1016
  const height = portrait ? 1016 : 648
  return {
    widthMm, heightMm, width, height,
    bleedX: BLEED_MM * width / widthMm,
    bleedY: BLEED_MM * height / heightMm,
    safeX: SAFE_MM * width / widthMm,
    safeY: SAFE_MM * height / heightMm
  }
}

export function blankDocument(): FabricDocument {
  return { version: '5.3.0', objects: [], background: '#ffffff' }
}
export function blankProject(orientation: Orientation = 'landscape'): CardProject {
  return { version: 1, name: 'Untitled Card', updatedAt: new Date().toISOString(), orientation, front: blankDocument(), back: blankDocument() }
}

/** Keep the same relative canvas location for object anchors while swapping orientation. */
export function reorientProject(project: CardProject, orientation: Orientation): CardProject {
  if (orientation === project.orientation) return project
  const previous = getCardConfig(project.orientation)
  const next = getCardConfig(orientation)
  const remap = (doc: FabricDocument): FabricDocument => ({
    ...doc,
    objects: doc.objects.map(object => {
      const { left, top } = object
      return {
        ...object,
        ...(typeof left === 'number' ? { left: left / previous.width * next.width } : {}),
        ...(typeof top === 'number' ? { top: top / previous.height * next.height } : {})
      }
    })
  })
  return { ...project, orientation, front: remap(project.front), back: remap(project.back), updatedAt: new Date().toISOString() }
}

export const isRasterDataUrl = (src: unknown): src is string =>
  typeof src === 'string' && src.length <= Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 256
  && /^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(src)

const allowedTypes = new Set(['rect', 'circle', 'ellipse', 'line', 'i-text', 'text', 'textbox', 'image', 'triangle', 'polygon', 'polyline', 'group'])
const forbidden = new Set(['__proto__', 'prototype', 'constructor', 'backgroundImage', 'overlayImage', 'filters', 'resizeFilter', 'crossOrigin', 'source'])
function normalizeFabricValue(value: unknown, depth = 0): unknown {
  if (depth > 24) throw Error('The project contains nested objects that are too deep.')
  if (typeof value === 'number' && (!Number.isFinite(value) || Math.abs(value) > 1_000_000)) throw Error('Invalid numeric value in card data.')
  if (Array.isArray(value)) {
    if (value.length > 8000) throw Error('The project contains too many card values.')
    return value.map(item => normalizeFabricValue(item, depth + 1))
  }
  if (!value || typeof value !== 'object') return value
  const input = value as Record<string, unknown>
  const output: Record<string, unknown> = {}
  if (input.type !== undefined && (typeof input.type !== 'string' || !allowedTypes.has(input.type))) throw Error('Unsupported Fabric object type in project.')
  if (input.type === 'image' && !isRasterDataUrl(input.src)) throw Error('All images must be embedded PNG, JPEG, or WebP files.')
  for (const [key, item] of Object.entries(input)) {
    if (forbidden.has(key) && item !== null && !(Array.isArray(item) && item.length === 0)) throw Error(`Unsupported property: ${key}.`)
    if (forbidden.has(key)) continue
    if (key === 'src' && (input.type !== 'image' || !isRasterDataUrl(item))) throw Error('Unexpected external media in project.')
    output[key] = normalizeFabricValue(item, depth + 1)
  }
  return output
}

export function parseProject(source: string): CardProject {
  if (source.length > MAX_PROJECT_BYTES || new TextEncoder().encode(source).byteLength > MAX_PROJECT_BYTES) throw Error('Project file exceeds 50 MB.')
  let value: Partial<CardProject>
  try { value = JSON.parse(source) as Partial<CardProject> } catch { throw Error('This is not a valid JSON project file.') }
  if (!value || value.version !== 1 || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120
      || typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))
      || (value.orientation !== 'landscape' && value.orientation !== 'portrait')) throw Error('Unsupported or incomplete PVC ID Card Studio project.')
  function side(input: unknown): FabricDocument {
    const doc = input as FabricDocument | null
    if (!doc || !Array.isArray(doc.objects) || doc.objects.length > 1000
        || (doc.background !== undefined && (typeof doc.background !== 'string' || doc.background.length > 100 || /url\s*\(/i.test(doc.background)))) throw Error('Invalid card canvas.')
    const seenIds = new Set<string>()
    const objects = doc.objects.filter(object => {
      if (!object || typeof object !== 'object' || typeof object.type !== 'string') throw Error('Invalid card layer.')
      return object.excludeFromExport !== true && object.isGuide !== true
    }).map(object => {
      const parsed = normalizeFabricValue(object) as FabricDocument['objects'][number]
      if (typeof parsed.id !== 'string' || !parsed.id || seenIds.has(parsed.id)) parsed.id = crypto.randomUUID()
      seenIds.add(parsed.id as string)
      return parsed
    })
    return { version: '5.3.0', objects, background: doc.background || '#ffffff' }
  }
  return { version: 1, name: value.name, updatedAt: value.updatedAt, orientation: value.orientation, front: side(value.front), back: side(value.back) }
}

export async function readImageDataUrl(file: File): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES || !/^image\/(?:png|jpeg|webp)$/i.test(file.type)) throw Error('Choose a PNG, JPEG or WebP image under 8 MB.')
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(Error('Could not read that image.'))
    reader.onload = () => typeof reader.result === 'string' && isRasterDataUrl(reader.result)
      ? resolve(reader.result) : reject(Error('Could not open that image.'))
    reader.readAsDataURL(file)
  })
}
