import type { CanvasObjectInfo } from '../types'
import { Icon, type IconName } from './Icon'

function layerIcon(type: string): IconName {
  const types: Record<string, IconName> = { 'i-text': 'text', textbox: 'text', text: 'text', image: 'image', rect: 'square', circle: 'circle', line: 'line' }
  return types[type] ?? 'layers'
}
export function LayerPanel({ layers, selected, onSelect, move, toggleLock, remove }: {
  layers: CanvasObjectInfo[]
  selected: CanvasObjectInfo | null
  onSelect: (id: string) => void
  move: (direction: 'forward' | 'backward') => void
  toggleLock: () => void
  remove: () => void
}) {
  return <section className="panel-section layer-panel">
    <div className="section-heading"><h2><Icon name="layers" /> Layers</h2><span className="count">{layers.length}</span></div>
    {layers.length ? <ul className="layer-list" aria-label="Object layers">
      {layers.map((layer) => <li key={layer.id}>
        <button className={'layer-row' + (selected?.id === layer.id ? ' active' : '')} type="button" aria-pressed={selected?.id === layer.id} onClick={() => onSelect(layer.id)}>
          <Icon name={layerIcon(layer.type)} /><span>{layer.name.trim() || layer.type}</span>
          {layer.locked ? <Icon name="lock" className="layer-lock" /> : null}
        </button>
      </li>)}
    </ul> : <p className="panel-empty">No objects on this side yet.</p>}
    <div className="layer-actions" role="toolbar" aria-label="Layer actions">
      <button className="icon-button" title="Bring forward" aria-label="Bring forward" disabled={!selected || selected.locked} onClick={() => move('forward')}><Icon name="forward" /></button>
      <button className="icon-button" title="Send backward" aria-label="Send backward" disabled={!selected || selected.locked} onClick={() => move('backward')}><Icon name="backward" /></button>
      <button className="icon-button" title={selected?.locked ? 'Unlock layer' : 'Lock layer'} aria-label={selected?.locked ? 'Unlock layer' : 'Lock layer'} disabled={!selected} onClick={toggleLock}><Icon name={selected?.locked ? 'unlock' : 'lock'} /></button>
      <button className="icon-button danger" title="Delete layer" aria-label="Delete layer" disabled={!selected || selected.locked} onClick={remove}><Icon name="trash" /></button>
    </div>
  </section>
}
