import { cloneElement, useId, useState, type ReactElement } from 'react'
import type { CanvasObjectInfo, ObjectPatch } from '../types'
import { Icon } from './Icon'

const fonts = ['Arial', 'Helvetica', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'sans-serif', 'serif', 'monospace']
const hex = (value: string | undefined, fallback: string) => /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback
type Update = (update: ObjectPatch) => void

function Control({ name, children }: { name: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{name}</label>{cloneElement(children, { id })}</div>
}
function NumericField({ name, value, change, min, max, step = 1 }: {
  name: string
  value: number | undefined
  change: (value: number) => void
  min?: number
  max?: number
  step?: number
}) {
  const displayed = Number.isFinite(value) ? Math.round((value ?? 0) * 10) / 10 : 0
  const [draft, setDraft] = useState<string | null>(null)
  return <Control name={name}><input type="number" value={draft ?? displayed} min={min} max={max} step={step}
    onFocus={() => setDraft(String(displayed))}
    onBlur={(e) => {
      const n = e.currentTarget.valueAsNumber
      if (Number.isFinite(n)) {
        const bounded = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))
        if (bounded !== value) change(bounded)
      }
      setDraft(null)
    }}
    onChange={(e) => {
      setDraft(e.target.value)
      const n = e.target.valueAsNumber
      if (Number.isFinite(n) && n >= (min ?? -Infinity) && n <= (max ?? Infinity)) change(n)
    }} /></Control>
}

export function PropertiesPanel({ object, update }: { object: CanvasObjectInfo | null; update: Update }) {
  const isText = !!object && ['text', 'i-text', 'textbox'].includes(object.type)
  const isPhoto = object?.type === 'image'
  return <section className="panel-section properties-panel" aria-label="Properties">
    <div className="section-heading"><h2><Icon name="settings" /> Properties</h2>{object ? <span className="panel-tag">{object.locked ? 'Locked' : object.name}</span> : null}</div>
    {!object ? <div className="properties-empty"><Icon name="pointer" /><p>Select an object on the card or in Layers to edit it.</p></div> :
      <fieldset key={object.id} disabled={object.locked} className="property-fields">
        <Control name="Layer name"><input value={object.name} maxLength={72} onChange={(e) => update({ name: e.target.value })} /></Control>
        {isText && <>
          <Control name="Text"><textarea rows={2} value={object.text ?? ''} onChange={(e) => update({ text: e.target.value })} /></Control>
          <Control name="Font family"><select value={object.fontFamily ?? 'Arial'} onChange={(e) => update({ fontFamily: e.target.value })}>
            {object.fontFamily && !fonts.includes(object.fontFamily) && <option>{object.fontFamily}</option>}
            {fonts.map((font) => <option key={font}>{font}</option>)}
          </select></Control>
          <div className="field-grid">
            <NumericField name="Font size" value={object.fontSize} min={4} max={400} change={(fontSize) => update({ fontSize })} />
            <Control name="Alignment"><select value={object.textAlign ?? 'left'} onChange={(e) => update({ textAlign: e.target.value as CanvasObjectInfo['textAlign'] })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></Control>
          </div>
          <div className="style-controls">
            <button type="button" className="button" aria-pressed={object.fontWeight === 'bold' || Number(object.fontWeight) >= 600} onClick={() => update({ fontWeight: object.fontWeight === 'bold' || Number(object.fontWeight) >= 600 ? 'normal' : 'bold' })}><b>B</b> Bold</button>
            <button type="button" className="button" aria-pressed={object.fontStyle === 'italic'} onClick={() => update({ fontStyle: object.fontStyle === 'italic' ? 'normal' : 'italic' })}><i>I</i> Italic</button>
          </div>
        </>}
        {isPhoto && <Control name="Frame"><select value={object.frame ?? 'none'} onChange={(e) => update({ frame: e.target.value as CanvasObjectInfo['frame'] })}><option value="none">None</option><option value="circle">Circle</option><option value="rounded">Rounded rectangle</option></select></Control>}
        {!isPhoto && <div className="field-grid">
          {object.type !== 'line' && <Control name={isText ? 'Text color' : 'Fill color'}><input type="color" value={hex(object.fill, '#253042')} onChange={(e) => update({ fill: e.target.value })} /></Control>}
          {!isText && <Control name="Border color"><input type="color" value={hex(object.stroke, '#253042')} onChange={(e) => update({ stroke: e.target.value })} /></Control>}
          {!isText && <NumericField name={object.type === 'line' ? 'Line width' : 'Border width'} value={object.strokeWidth} min={0} max={100} change={(strokeWidth) => update({ strokeWidth })} />}
        </div>}
        <div className="field-grid">
          <NumericField name="X position" value={object.left} change={(left) => update({ left })} />
          <NumericField name="Y position" value={object.top} change={(top) => update({ top })} />
          <NumericField name="Width" value={object.width} min={1} max={5000} change={(width) => update({ width })} />
          {object.type !== 'line' && <NumericField name="Height" value={object.height} min={1} max={5000} change={(height) => update({ height })} />}
          <NumericField name="Rotation" value={object.angle} change={(angle) => update({ angle })} />
          <NumericField name="Opacity (%)" value={(object.opacity ?? 1) * 100} min={0} max={100} change={(opacity) => update({ opacity: opacity / 100 })} />
        </div>
      </fieldset>}
  </section>
}
