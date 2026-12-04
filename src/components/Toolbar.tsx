import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from './Icon'

export interface ToolbarProps {
  disabled?: boolean
  addText: () => void
  addImage: (file: File) => void
  addShape: (name: 'rectangle' | 'circle' | 'line') => void
  addQRCode: (value: string) => Promise<void>
  addBarcode: (value: string) => Promise<void>
}
export function Toolbar({ disabled, addText, addImage, addShape, addQRCode, addBarcode }: ToolbarProps) {
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<'qr' | 'barcode' | null>(null)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  useEffect(() => {
    if (mode && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [mode])
  const tools: [IconName, string, () => void][] = [
    ['text', 'Text', addText], ['image', 'Image', () => input.current?.click()],
    ['square', 'Rectangle', () => addShape('rectangle')], ['circle', 'Circle', () => addShape('circle')],
    ['line', 'Line', () => addShape('line')], ['qr', 'QR code', () => open('qr')], ['barcode', 'Barcode', () => open('barcode')],
  ]
  function open(next: 'qr' | 'barcode') { setMode(next); setValue(''); setError('') }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!value.trim() || !mode || working) return
    setWorking(true)
    setError('')
    try {
      await (mode === 'qr' ? addQRCode(value.trim()) : addBarcode(value.trim()))
      setMode(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate the code.')
    } finally {
      setWorking(false)
    }
  }
  return <>
    <div className="tool-strip" role="toolbar" aria-label="Add objects">
      {tools.map(([icon, label, action]) => <button className="tool" type="button" disabled={disabled} key={icon} onClick={action} title={label}>
        <Icon name={icon} /><span>{label}</span>
      </button>)}
      <input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
        const file = e.currentTarget.files?.[0]
        e.currentTarget.value = ''
        if (file) addImage(file)
      }} />
    </div>
    {mode && <dialog ref={dialog} className="modal" aria-labelledby="code-title" onCancel={(e) => {
      e.preventDefault()
      if (!working) setMode(null)
    }}>
      <form onSubmit={submit}>
        <div className="modal-heading"><h2 id="code-title">{mode === 'qr' ? 'Add QR code' : 'Add Code 128 barcode'}</h2>
        <button type="button" className="icon-button" title="Close" aria-label="Close" disabled={working} onClick={() => setMode(null)}><Icon name="close" /></button></div>
        <p>{mode === 'qr' ? 'Encode plain text, an ID, or a URL. Encoding runs offline.' : 'Use printable ASCII, such as an employee or membership ID.'}</p>
        <label className="field"><span>Content</span><input autoFocus required value={value} maxLength={mode === 'qr' ? 2048 : 100} onChange={(e) => setValue(e.target.value)} /></label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="modal-actions"><button className="button" type="button" disabled={working} onClick={() => setMode(null)}>Cancel</button>
        <button className="button primary" type="submit" disabled={working || !value.trim()}>{working ? 'Generating…' : 'Add to card'}</button></div>
      </form>
    </dialog>}
  </>
}
