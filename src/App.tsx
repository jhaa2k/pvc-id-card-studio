import { useEffect, useRef, useState } from 'react'
import Canvas, { type CanvasHandle } from './components/Canvas'
import { Icon } from './components/Icon'
import { LayerPanel } from './components/LayerPanel'
import { PropertiesPanel } from './components/PropertiesPanel'
import { SidePanel } from './components/SidePanel'
import { Toolbar } from './components/Toolbar'
import { useDesignStore } from './store/useDesignStore'
import { templates } from './templates'
import type { CanvasObjectInfo, CardProject, CardSide, Orientation } from './types'
import { blankProject, getCardConfig, readImageDataUrl, reorientProject } from './utils/cardConfig'
import { exportImage, exportPdf, loadProject, printCard, saveProject } from './utils/exporters'

export default function App() {
  const { project, side, revision, dirty, guides, setSide, setName, setGuides, updateDocument, replaceProject, updateOrientation, markSaved } = useDesignStore()
  const canvas = useRef<CanvasHandle>(null)
  const projectInput = useRef<HTMLInputElement>(null)
  const exportMenu = useRef<HTMLDetailsElement>(null)
  const busyRef = useRef(false)
  const [selection, setSelection] = useState<CanvasObjectInfo | null>(null)
  const [layers, setLayers] = useState<CanvasObjectInfo[]>([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null)
  const [jpgQuality, setJpgQuality] = useState(92)
  const config = getCardConfig(project.orientation)

  const toast = (text: string, error = false) => setStatus({ text, error })
  function resetSurface() { setReady(false); setSelection(null); setLayers([]) }
  function canReplace() { return !dirty || window.confirm('Discard unsaved changes to this card?') }
  function openProject(next: CardProject, changed = false) { resetSurface(); replaceProject(next, changed) }

  async function run(operation: () => Promise<boolean | void>, success?: string) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setStatus(null)
    try {
      const result = await operation()
      if (result !== false && success) toast(success)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Something went wrong.', true)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function save() {
    if (!ready) return
    const snapshot = { ...useDesignStore.getState().project, updatedAt: new Date().toISOString() }
    if (!snapshot.name.trim()) { toast('Enter a project name before saving.', true); return }
    void run(async () => {
      if (!await saveProject(snapshot)) return false
      markSaved(snapshot)
      return true
    }, 'Project saved.')
  }
  function load(file?: File) {
    void run(async () => {
      const result = await loadProject(file)
      if (!result) return false
      openProject(result)
      return true
    }, 'Project opened.')
  }
  function startLoad() {
    if (!canReplace() || busyRef.current) return
    if (window.cardStudio) load()
    else projectInput.current?.click()
  }
  function changeSide(next: CardSide) {
    if (next === side || busyRef.current) return
    resetSurface()
    setSide(next)
  }
  function changeOrientation(next: Orientation) {
    if (next === project.orientation || busyRef.current) return
    const snapshot = useDesignStore.getState().project
    resetSurface()
    updateOrientation(reorientProject(snapshot, next))
  }
  function chooseTemplate(id: string) {
    const template = templates.find((entry) => entry.id === id)
    if (!template || busyRef.current || !canReplace()) return
    openProject(template.create(project.orientation), true)
    toast(`${template.name} applied to both sides.`)
  }
  function exportCurrent(format: 'png' | 'jpeg') {
    exportMenu.current?.removeAttribute('open')
    void run(() => exportImage(useDesignStore.getState().project, side, format, jpgQuality / 100), `${side === 'front' ? 'Front' : 'Back'} ${format === 'png' ? 'PNG' : 'JPG'} exported.`)
  }

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })

  return <div className="studio-shell">
    <header className="app-header">
      <div className="wordmark"><span className="wordmark-icon"><Icon name="card" /></span><span><b>PVC ID Card Studio</b><small>DESKTOP DESIGN WORKSPACE</small></span></div>
      <div className="project-title">
        <label htmlFor="project-name" className="sr-only">Project name</label>
        <input id="project-name" value={project.name} maxLength={120} onChange={(e) => setName(e.target.value)} onBlur={(e) => { if (!e.currentTarget.value.trim()) setName('Untitled Card') }} />
        <span className={'save-indicator' + (dirty ? ' unsaved' : '')} title={dirty ? 'Unsaved changes' : 'No unsaved changes'} aria-label={dirty ? 'Unsaved changes' : 'No unsaved changes'} />
      </div>
      <nav className="file-actions" aria-label="Project actions">
        <button type="button" className="button" disabled={busy} onClick={() => { if (canReplace()) { openProject(blankProject(project.orientation)); toast('Blank card created.') } }}><Icon name="plus" /><span>New</span></button>
        <button type="button" className="button" disabled={busy} onClick={startLoad}><Icon name="folder" /><span>Open</span></button>
        <button type="button" className="button" disabled={busy || !ready} onClick={save}><Icon name="save" /><span>Save</span></button>
        <details className="export-details" ref={exportMenu}>
          <summary className="button" aria-label="Export card"><Icon name="download" /><span>Export</span><Icon name="chevron" className="caret" /></summary>
          <div className="export-options">
            <p>Export {side} side</p>
            <button type="button" disabled={busy || !ready} onClick={() => exportCurrent('png')}>PNG <span>300 DPI</span></button>
            <label className="field quality-field"><span>JPG quality <b>{jpgQuality}%</b></span><input type="range" min={20} max={100} value={jpgQuality} onChange={(e) => setJpgQuality(e.target.valueAsNumber)} /></label>
            <button type="button" disabled={busy || !ready} onClick={() => exportCurrent('jpeg')}>JPG <span>300 DPI</span></button>
            <hr />
            <button type="button" disabled={busy || !ready} onClick={() => { exportMenu.current?.removeAttribute('open'); void run(() => exportPdf(useDesignStore.getState().project), 'Front and back PDF exported.') }}>Print-ready PDF <span>2 pages</span></button>
          </div>
        </details>
        <button type="button" className="button primary" disabled={busy || !ready} onClick={() => void run(() => printCard(useDesignStore.getState().project), window.cardStudio ? 'Print job submitted.' : 'Print dialog opened.')}><Icon name="print" /><span>Print</span></button>
      </nav>
      <input ref={projectInput} type="file" accept="application/json,.json" hidden onChange={(e) => {
        const file = e.currentTarget.files?.[0]
        e.currentTarget.value = ''
        if (file) load(file)
      }} />
    </header>
    <div className="editor-layout">
      <SidePanel {...{ side, templates, guides, setGuides }} orientation={project.orientation} chooseSide={changeSide} chooseOrientation={changeOrientation} chooseTemplate={chooseTemplate} />
      <main className="editor-main" aria-label="Card editor">
        <div className="editor-tools">
          <Toolbar disabled={busy || !ready}
            addText={() => canvas.current?.addText()}
            addShape={(shape) => canvas.current?.addShape(shape)}
            addImage={(file) => void run(async () => { const source = await readImageDataUrl(file); await canvas.current?.addImage(source) })}
            addQRCode={async (value) => { await canvas.current?.addQRCode(value) }}
            addBarcode={async (value) => { await canvas.current?.addBarcode(value) }} />
        </div>
        <div className="stage-area">
          <div className="stage-label"><span className="stage-dot" />{side === 'front' ? 'FRONT' : 'BACK'} SIDE</div>
          <div className="stage-canvas">
            <Canvas key={`${revision}-${side}-${project.orientation}`} ref={canvas} orientation={project.orientation} document={project[side]} showGuides={guides}
              onChange={updateDocument} onReadyChange={setReady} onError={(message) => toast(message, true)}
              onSelectionChange={(item, stack) => { setSelection(item); setLayers(stack) }} />
          </div>
          <div className="stage-footer"><span>{config.widthMm} × {config.heightMm} mm</span><span>{config.width} × {config.height} px</span></div>
        </div>
      </main>
      <aside className="right-panel" aria-label="Inspector">
        <PropertiesPanel object={selection} update={(patch) => canvas.current?.updateSelected(patch)} />
        <LayerPanel selected={selection} layers={layers} onSelect={(id) => canvas.current?.select(id)} move={(direction) => canvas.current?.moveSelected(direction)} toggleLock={() => canvas.current?.toggleLock()} remove={() => canvas.current?.removeSelected()} />
      </aside>
    </div>
    <footer className="status-bar">
      <span className="offline-label"><i /> OFFLINE WORKSPACE</span>
      {status ? <span className={status.error ? 'status-error' : 'status-success'} role={status.error ? 'alert' : 'status'}>{status.text}</span> : <span role="status">{busy ? 'Working…' : ready ? 'Ready' : 'Loading card…'}</span>}
      <span className="status-mode">{window.cardStudio ? 'Desktop' : 'Browser'} mode</span>
    </footer>
  </div>
}
