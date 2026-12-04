import { fabric } from 'fabric'
import { jsPDF } from 'jspdf'
import type { CardProject, CardSide, FabricDocument, Orientation } from '../types'
import { DPI, getCardConfig, MAX_PROJECT_BYTES, parseProject } from './cardConfig'

export async function createStaticCard(doc: FabricDocument, orientation: Orientation): Promise<fabric.StaticCanvas> {
  const { width, height } = getCardConfig(orientation)
  const canvas = new fabric.StaticCanvas(document.createElement('canvas'), {
    width, height, enableRetinaScaling: false, renderOnAddRemove: false
  })
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(Error('Card data took too long to load.')), 20_000)
      try {
        canvas.loadFromJSON({ ...doc, objects: doc.objects.filter(object => !object.excludeFromExport && !object.isGuide) }, () => {
          window.clearTimeout(timeout)
          resolve()
        })
      } catch (err) {
        window.clearTimeout(timeout)
        reject(err)
      }
    })
    canvas.renderAll()
    return canvas
  } catch (err) {
    canvas.dispose()
    throw err
  }
}

function filename(name: string, extension: string) {
  const base = name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[ .]+$/g, '').slice(0, 95)
  return `${base || 'card'}.${extension}`
}
function fromDataUrl(dataUrl: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), value => value.charCodeAt(0))
}
function toDataUrl(bytes: Uint8Array, mime: string) {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  return `data:${mime};base64,${btoa(binary)}`
}
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const b of bytes) {
    crc ^= b
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

/** Replaces Chromium's density metadata without re-encoding any pixels. */
export function setPngDensity(dataUrl: string, dpi = DPI): string {
  const source = fromDataUrl(dataUrl)
  const view = new DataView(source.buffer)
  const phys = new Uint8Array(21)
  const outView = new DataView(phys.buffer)
  outView.setUint32(0, 9)
  phys.set([112, 72, 89, 115], 4) // pHYs
  const pixelsPerMetre = Math.round(dpi / .0254)
  outView.setUint32(8, pixelsPerMetre); outView.setUint32(12, pixelsPerMetre)
  phys[16] = 1
  outView.setUint32(17, crc32(phys.subarray(4, 17)))
  const chunks: Uint8Array[] = [source.subarray(0, 8)]
  for (let at = 8; at + 12 <= source.length;) {
    const length = view.getUint32(at) + 12
    if (at + length > source.length) throw Error('Invalid PNG export.')
    const type = String.fromCharCode(...source.subarray(at + 4, at + 8))
    if (type !== 'pHYs') chunks.push(source.subarray(at, at + length))
    if (type === 'IHDR') chunks.push(phys)
    at += length
  }
  const png = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) { png.set(chunk, offset); offset += chunk.length }
  return toDataUrl(png, 'image/png')
}

function setJpegDensity(url: string, dpi = DPI) {
  const data = fromDataUrl(url)
  for (let offset = 2; offset + 16 < data.length && data[offset] === 255;) {
    const mark = data[offset + 1]
    if (mark === 0xda || mark === 0xd9) break
    const len = data[offset + 2] * 256 + data[offset + 3]
    if (len < 2 || offset + 2 + len > data.length) break
    if (mark === 0xe0 && len >= 16 && String.fromCharCode(...data.subarray(offset + 4, offset + 9)) === 'JFIF\0') {
      const view = new DataView(data.buffer)
      data[offset + 11] = 1
      view.setUint16(offset + 12, dpi); view.setUint16(offset + 14, dpi)
      return toDataUrl(data, 'image/jpeg')
    }
    offset += 2 + len
  }
  const marker = new Uint8Array([255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 2, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0])
  const output = new Uint8Array(data.length + marker.length)
  output.set(data.subarray(0, 2)); output.set(marker, 2); output.set(data.subarray(2), 2 + marker.length)
  return toDataUrl(output, 'image/jpeg')
}

function download(blob: Blob, file: string) {
  const link = document.createElement('a')
  const objectUrl = URL.createObjectURL(blob)
  link.href = objectUrl
  link.download = file
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}

export async function saveProject(project: CardProject): Promise<boolean> {
  const json = JSON.stringify({ ...project, updatedAt: new Date().toISOString() }, null, 2)
  if (new TextEncoder().encode(json).byteLength > MAX_PROJECT_BYTES) throw Error('Project exceeds 50 MB. Use smaller images before saving.')
  const file = filename(project.name, 'json')
  if (window.cardStudio) return window.cardStudio.saveProject(file, json)
  download(new Blob([json], { type: 'application/json' }), file)
  return true
}

export async function loadProject(browserFile?: File): Promise<CardProject | null> {
  const json = browserFile ? await (async () => {
    if (browserFile.size > MAX_PROJECT_BYTES) throw Error('Project file exceeds 50 MB.')
    return browserFile.text()
  })() : await window.cardStudio?.loadProject()
  return json == null ? null : parseProject(json)
}

export async function rasterize(doc: FabricDocument, orientation: Orientation, format: 'png' | 'jpeg' = 'png', quality = .92): Promise<string> {
  const canvas = await createStaticCard(doc, orientation)
  try {
    const data = canvas.toDataURL({ format, quality: Math.min(1, Math.max(.1, quality)), multiplier: 1 })
    return format === 'png' ? setPngDensity(data) : setJpegDensity(data)
  } finally { canvas.dispose() }
}

export async function exportImage(project: CardProject, side: CardSide, format: 'png' | 'jpg' | 'jpeg', quality = .92): Promise<boolean> {
  const normalized = format === 'png' ? 'png' : 'jpeg'
  const data = await rasterize(project[side], project.orientation, normalized, quality)
  const file = filename(`${project.name}-${side}`, normalized === 'png' ? 'png' : 'jpg')
  if (window.cardStudio) return window.cardStudio.saveImage(file, data)
  download(new Blob([fromDataUrl(data)], { type: `image/${normalized}` }), file)
  return true
}

async function renderBoth(project: CardProject) {
  const front = await rasterize(project.front, project.orientation)
  const back = await rasterize(project.back, project.orientation)
  return { front, back, ...getCardConfig(project.orientation) }
}

export async function exportPdf(project: CardProject): Promise<boolean> {
  const { front, back, widthMm, heightMm } = await renderBoth(project)
  const format: [number, number] = [widthMm, heightMm]
  const pdf = new jsPDF({ orientation: project.orientation, unit: 'mm', format, precision: 10, compress: true })
  pdf.setProperties({ title: project.name, creator: 'PVC ID Card Studio' })
  pdf.addImage(front, 'PNG', 0, 0, widthMm, heightMm)
  pdf.addPage(format, project.orientation)
  pdf.addImage(back, 'PNG', 0, 0, widthMm, heightMm)
  const file = filename(project.name, 'pdf')
  const data = new Uint8Array(pdf.output('arraybuffer'))
  if (window.cardStudio) return window.cardStudio.savePdf(file, data)
  download(new Blob([data], { type: 'application/pdf' }), file)
  return true
}

export async function printCard(project: CardProject): Promise<boolean> {
  const { front, back, widthMm, heightMm } = await renderBoth(project)
  if (window.cardStudio) return window.cardStudio.printCard(front, back, widthMm, heightMm)
  const frame = document.createElement('iframe')
  frame.title = 'Card print preview'
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0' })
  document.body.append(frame)
  try {
    const target = frame.contentDocument
    const win = frame.contentWindow
    if (!target || !win) throw Error('Could not create the print preview.')
    const style = target.createElement('style')
    style.textContent = `@page{size:${widthMm}mm ${heightMm}mm;margin:0}html,body{margin:0;padding:0}img{display:block;width:${widthMm}mm;height:${heightMm}mm;break-inside:avoid}img+img{break-before:page}`
    target.head.append(style)
    await Promise.all([front, back].map(url => {
      const image = target.createElement('img')
      image.src = url
      target.body.append(image)
      return image.decode()
    }))
    win.addEventListener('afterprint', () => frame.remove(), { once: true })
    window.setTimeout(() => frame.remove(), 5 * 60_000)
    win.focus()
    win.print()
    return true
  } catch (error) {
    frame.remove()
    throw error
  }
}
