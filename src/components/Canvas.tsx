import { fabric } from 'fabric'
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { CanvasObjectInfo, FabricDocument, Frame, ObjectPatch, Orientation, ShapeKind } from '../types'
import { generateBarcode, generateQrCode } from '../utils/barcode'
import { blankDocument, getCardConfig, isRasterDataUrl } from '../utils/cardConfig'
import { createStaticCard } from '../utils/exporters'

type Layer = fabric.Object & {
  id?: string
  name?: string
  layerLocked?: boolean
  frame?: Frame
  isGuide?: boolean
}
const customFields = ['id', 'name', 'layerLocked', 'frame']
const invalidObjects = new Set(['activeSelection'])
export interface CanvasHandle {
  getDocument(): FabricDocument
  addText(text?: string): void
  addShape(kind: ShapeKind): void
  addImage(dataUrl: string): Promise<void>
  addQRCode(value: string): Promise<void>
  addBarcode(value: string): Promise<void>
  select(id: string): void
  updateSelected(patch: ObjectPatch): void
  removeSelected(): void
  moveSelected(direction: 'forward' | 'backward'): void
  toggleLock(): void
}
interface Props {
  orientation: Orientation
  document: FabricDocument
  onChange(doc: FabricDocument): void
  onSelectionChange(selection: CanvasObjectInfo | null, layers: CanvasObjectInfo[]): void
  showGuides?: boolean
  onReadyChange?(ready: boolean): void
  onError?(message: string): void
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === 'string' ? value : fallback
}
function info(object: Layer): CanvasObjectInfo {
  const text = object as fabric.IText
  const resolvedAlign = text.textAlign === 'center' || text.textAlign === 'right' ? text.textAlign : 'left'
  return {
    id: object.id || '', name: object.name || object.type || 'Layer', type: object.type || 'object',
    locked: !!object.layerLocked, left: Math.round(object.left || 0), top: Math.round(object.top || 0),
    width: Math.round(object.getScaledWidth()), height: Math.round(object.getScaledHeight()),
    angle: Math.round(object.angle || 0), opacity: object.opacity ?? 1,
    fill: stringValue(object.fill, '#ffffff'), stroke: stringValue(object.stroke, '#000000'),
    strokeWidth: object.strokeWidth || 0, text: text.text || '', fontFamily: text.fontFamily || 'Arial',
    fontSize: text.fontSize || 36, fontWeight: String(text.fontWeight || 'normal'),
    fontStyle: text.fontStyle || 'normal', textAlign: resolvedAlign, frame: object.frame || 'none'
  }
}
function markLocked(object: Layer, locked: boolean) {
  object.layerLocked = locked
  object.set({
    lockMovementX: locked, lockMovementY: locked, lockRotation: locked,
    lockScalingX: locked, lockScalingY: locked, lockSkewingX: locked, lockSkewingY: locked,
    hasControls: !locked
  })
  if (object.type === 'i-text' || object.type === 'textbox') {
    const text = object as fabric.IText
    if (text.isEditing) text.exitEditing()
    text.set({ editable: !locked })
  }
}
function prepare(object: Layer) {
  object.id ||= crypto.randomUUID()
  object.name ||= object.type || 'Object'
  object.set({ cornerStyle: 'circle', transparentCorners: false, cornerColor: '#b3eb5e', cornerStrokeColor: '#18220c', borderColor: '#b3eb5e', cornerSize: 12, padding: 1 })
  markLocked(object, !!object.layerLocked)
}
function createGuides(canvas: fabric.Canvas, orientation: Orientation, visible: boolean) {
  const old = canvas.getObjects().filter(object => (object as Layer).isGuide)
  if (old.length) canvas.remove(...old)
  if (!visible) return
  const { width, height, bleedX, bleedY, safeX, safeY } = getCardConfig(orientation)
  const guide = (name: string, left: number, top: number, w: number, h: number, stroke: string) => {
    const shape = new fabric.Rect({
      left, top, width: w, height: h, fill: 'transparent', stroke, strokeWidth: 2,
      strokeDashArray: [8, 5], strokeUniform: true, evented: false, selectable: false,
      excludeFromExport: true, objectCaching: false
    }) as Layer
    shape.name = name; shape.isGuide = true; markLocked(shape, true)
    return shape
  }
  canvas.add(guide('Safe area', safeX, safeY, width - safeX * 2, height - safeY * 2, '#38cbb1'))
  canvas.add(guide('Bleed', -bleedX, -bleedY, width + bleedX * 2, height + bleedY * 2, '#f49d65'))
}
function setFrame(object: Layer, frame: Frame) {
  if (object.type !== 'image') return
  object.frame = frame
  const width = object.width || 0
  const height = object.height || 0
  const common = { originX: 'center' as const, originY: 'center' as const, left: 0, top: 0, strokeWidth: 0 }
  object.set('clipPath', frame === 'none' ? undefined
    : frame === 'circle' ? new fabric.Circle({ ...common, radius: Math.min(width, height) / 2 })
    : new fabric.Rect({ ...common, width, height, rx: Math.min(width, height) * .12, ry: Math.min(width, height) * .12 }))
  object.dirty = true
}

const Canvas = forwardRef<CanvasHandle, Props>(function Canvas(props, ref) {
  const { orientation, showGuides = true } = props
  const host = useRef<HTMLDivElement>(null)
  const element = useRef<HTMLCanvasElement>(null)
  const canvasRef = useRef<fabric.Canvas>()
  const lastDocument = useRef<FabricDocument>()
  const documentGeneration = useRef(0)
  const switching = useRef(false)
  const propsRef = useRef(props)
  propsRef.current = props
  const [scale, setScale] = useState(1)
  const dimensions = getCardConfig(orientation)

  function allLayers(canvas: fabric.Canvas) {
    return (canvas.getObjects() as Layer[]).filter(o => !o.isGuide && o.excludeFromExport !== true)
  }
  function updateSelection(canvas: fabric.Canvas) {
    const selected = canvas.getActiveObject() as Layer | undefined
    propsRef.current.onSelectionChange(selected && !invalidObjects.has(selected.type || '') ? info(selected) : null,
      allLayers(canvas).map(info).reverse())
  }
  function getDocument(): FabricDocument {
    const canvas = canvasRef.current
    if (!canvas || switching.current) return propsRef.current.document || blankDocument()
    const json = canvas.toJSON(customFields) as unknown as FabricDocument
    return { version: json.version, background: json.background || '#ffffff', objects: json.objects }
  }
  function changed(canvas: fabric.Canvas) {
    if (switching.current || canvas !== canvasRef.current) return
    const current = getDocument()
    lastDocument.current = current
    propsRef.current.onChange(current)
    updateSelection(canvas)
  }

  useLayoutEffect(() => {
    const node = element.current
    if (!node) return
    const canvas = new fabric.Canvas(node, {
      preserveObjectStacking: true, selection: false, enableRetinaScaling: false, renderOnAddRemove: false,
      stopContextMenu: true
    })
    canvasRef.current = canvas
    canvas.on('selection:created', () => updateSelection(canvas))
    canvas.on('selection:updated', () => updateSelection(canvas))
    canvas.on('selection:cleared', () => updateSelection(canvas))
    canvas.on('object:modified', () => changed(canvas))
    canvas.on('text:changed', () => changed(canvas))
    return () => {
      documentGeneration.current++
      canvas.dispose()
      canvasRef.current = undefined
    }
  }, [])

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setScale(Math.max(.015, Math.min(1, (width - 16) / (dimensions.width + dimensions.bleedX * 2), (height - 16) / (dimensions.height + dimensions.bleedY * 2))))
      canvasRef.current?.calcOffset()
    })
    if (host.current) observer.observe(host.current)
    return () => observer.disconnect()
  }, [dimensions.width, dimensions.height, dimensions.bleedX, dimensions.bleedY])

  useLayoutEffect(() => {
    canvasRef.current?.calcOffset()
  }, [scale])

  // Stage network-free deserialization offscreen and discard stale completions.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || props.document === lastDocument.current) return
    const generation = ++documentGeneration.current
    switching.current = true
    propsRef.current.onReadyChange?.(false)
    canvas.setDimensions({ width: dimensions.width, height: dimensions.height })
    canvas.discardActiveObject(); canvas.clear()
    canvas.renderAll(); updateSelection(canvas)
    void createStaticCard(props.document, orientation).then(staging => {
      const objects = staging.getObjects() as Layer[]
      const background = staging.backgroundColor || '#ffffff'
      staging.remove(...objects)
      staging.dispose()
      if (generation !== documentGeneration.current || canvasRef.current !== canvas) return
      objects.forEach(prepare)
      canvas.backgroundColor = background
      canvas.add(...objects)
      createGuides(canvas, orientation, propsRef.current.showGuides !== false)
      canvas.renderAll()
      lastDocument.current = props.document
      switching.current = false
      updateSelection(canvas)
      propsRef.current.onReadyChange?.(true)
    }).catch(error => {
      if (generation !== documentGeneration.current || canvasRef.current !== canvas) return
      propsRef.current.onError?.(error instanceof Error ? error.message : 'Could not open that canvas.')
    })
  }, [props.document, orientation, dimensions.width, dimensions.height])

  useEffect(() => {
    const canvas = canvasRef.current
    if (canvas && !switching.current) {
      createGuides(canvas, orientation, showGuides)
      canvas.requestRenderAll()
    }
  }, [showGuides, orientation])

  useImperativeHandle(ref, () => {
    function requireCanvas() {
      const canvas = canvasRef.current
      if (!canvas || switching.current) throw Error('The card is still loading.')
      return canvas
    }
    function selected() {
      const canvas = requireCanvas()
      return [canvas, canvas.getActiveObject() as Layer | undefined] as const
    }
    function addObject(source: unknown, name: string) {
      const object = source as Layer
      const canvas = requireCanvas()
      object.name = name
      object.set({ left: canvas.getWidth() / 2, top: canvas.getHeight() / 2, originX: 'center', originY: 'center' })
      prepare(object)
      canvas.add(object)
      createGuides(canvas, propsRef.current.orientation, propsRef.current.showGuides !== false)
      canvas.setActiveObject(object)
      object.setCoords()
      canvas.requestRenderAll()
      changed(canvas)
    }
    async function imageLayer(source: string, name: string, targetWidth: number, beforeLoad = documentGeneration.current) {
      if (!isRasterDataUrl(source)) throw Error('Only embedded PNG, JPEG or WebP images can be added.')
      const img = new Image()
      img.src = source
      try { await img.decode() } catch { throw Error('Could not decode that image.') }
      if (beforeLoad !== documentGeneration.current) return
      if (img.naturalWidth > 8192 || img.naturalHeight > 8192 || img.naturalWidth * img.naturalHeight > 32_000_000) throw Error('Image resolution is too large. Use an image under 8,192 px per edge and 32 MP.')
      const canvas = requireCanvas()
      const layer = new fabric.Image(img)
      const factor = Math.min(targetWidth / img.naturalWidth, canvas.getHeight() * .76 / img.naturalHeight, 1)
      layer.scale(factor)
      addObject(layer as Layer, name)
    }
    const safeSize = (value: number) => Math.min(5000, Math.max(1, value))
    return {
      getDocument,
      addText: (text = 'New text') => addObject(new fabric.IText(text, { fill: '#162236', fontFamily: 'Arial', fontSize: 54, strokeWidth: 0 }), 'Text'),
      addShape(kind) {
        const common = { fill: '#822af5', stroke: '#463584', strokeWidth: 4 }
        const shape = kind === 'circle' ? new fabric.Circle({ ...common, radius: 86 })
          : kind === 'line' ? new fabric.Line([0, 0, 230, 0], { ...common, fill: '#463584', strokeWidth: 8 })
            : new fabric.Rect({ ...common, width: 230, height: 145, rx: 8, ry: 8 })
        addObject(shape, kind[0].toUpperCase() + kind.slice(1))
      },
      addImage: (source) => imageLayer(source, 'Image', 320),
      async addQRCode(value) {
        const generation = documentGeneration.current
        await imageLayer(await generateQrCode(value), 'QR Code', 220, generation)
      },
      async addBarcode(value) { await imageLayer(generateBarcode(value), 'Code 128', 430) },
      select(id) {
        const canvas = requireCanvas()
        const layer = allLayers(canvas).find(item => item.id === id)
        if (layer) canvas.setActiveObject(layer)
        else canvas.discardActiveObject()
        updateSelection(canvas)
        canvas.requestRenderAll()
      },
      updateSelected(patch) {
        const [canvas, object] = selected()
        if (!object || object.layerLocked || invalidObjects.has(object.type || '')) return
        const { frame, width, height, fontWeight, fontStyle, text, fontSize, fontFamily, textAlign, name, ...rest } = patch
        object.set(rest)
        if (name !== undefined) object.name = name.trim() || object.type || 'Layer'
        if (width !== undefined && Number.isFinite(width) && object.getScaledWidth() > 0) object.set('scaleX', (object.scaleX || 1) * safeSize(width) / object.getScaledWidth())
        if (height !== undefined && Number.isFinite(height) && object.getScaledHeight() > 0) object.set('scaleY', (object.scaleY || 1) * safeSize(height) / object.getScaledHeight())
        if (frame) setFrame(object, frame)
        if (object instanceof fabric.Text) {
          if (text !== undefined) object.set('text', text)
          if (fontSize !== undefined) object.set('fontSize', Math.min(400, Math.max(4, fontSize)))
          if (fontWeight !== undefined) object.set('fontWeight', fontWeight)
          if (fontStyle !== undefined) object.set('fontStyle', fontStyle === 'italic' ? 'italic' : 'normal')
          if (fontFamily !== undefined) object.set('fontFamily', fontFamily)
          if (textAlign !== undefined) object.set('textAlign', textAlign)
        }
        object.setCoords()
        canvas.requestRenderAll()
        changed(canvas)
      },
      removeSelected() {
        const [canvas, object] = selected()
        if (!object || object.layerLocked || invalidObjects.has(object.type || '')) return
        canvas.discardActiveObject()
        canvas.remove(object)
        canvas.requestRenderAll()
        changed(canvas)
      },
      moveSelected(direction) {
        const [canvas, object] = selected()
        if (!object || object.layerLocked) return
        const layers = allLayers(canvas)
        const i = layers.indexOf(object)
        if (direction === 'forward' && i < layers.length - 1) canvas.bringForward(object)
        else if (direction === 'backward' && i > 0) canvas.sendBackwards(object)
        canvas.requestRenderAll()
        changed(canvas)
      },
      toggleLock() {
        const [canvas, object] = selected()
        if (!object || invalidObjects.has(object.type || '')) return
        markLocked(object, !object.layerLocked)
        canvas.requestRenderAll()
        changed(canvas)
      }
    }
  })
  const outerW = dimensions.width + 2 * dimensions.bleedX
  const outerH = dimensions.height + 2 * dimensions.bleedY
  return (
    <div ref={host} className="card-canvas-host" style={{ width: '100%', height: '100%', minHeight: 150, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
      <div style={{ width: outerW * scale, height: outerH * scale, flexShrink: 0 }}>
        <div style={{ position: 'relative', width: outerW, height: outerH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {showGuides && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, border: '2px dashed #f49d65', pointerEvents: 'none' }} />}
          <div style={{ position: 'absolute', left: dimensions.bleedX, top: dimensions.bleedY, width: dimensions.width, height: dimensions.height, boxShadow: '0 12px 42px #0008', background: '#fff' }}>
            <canvas ref={element} aria-label="Card design canvas" />
          </div>
        </div>
      </div>
    </div>
  )
})
export default Canvas
