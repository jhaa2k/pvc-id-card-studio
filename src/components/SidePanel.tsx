import type { CardSide, Orientation } from '../types'
import { Icon } from './Icon'

interface TemplateChoice { id: string; name: string; description: string }
export function SidePanel({ side, orientation, templates, chooseSide, chooseOrientation, chooseTemplate, guides, setGuides }: {
  side: CardSide
  orientation: Orientation
  templates: readonly TemplateChoice[]
  chooseSide: (side: CardSide) => void
  chooseOrientation: (orientation: Orientation) => void
  chooseTemplate: (id: string) => void
  guides: boolean
  setGuides: (guides: boolean) => void
}) {
  return <aside className="left-panel" aria-label="Card settings and templates">
    <section className="panel-section">
      <div className="section-heading"><h2>Card setup</h2><span className="panel-tag">CR80</span></div>
      <div className="field"><span>Side</span><div className="segments" role="group" aria-label="Card side">
        <button type="button" aria-pressed={side === 'front'} onClick={() => chooseSide('front')}>Front</button>
        <button type="button" aria-pressed={side === 'back'} onClick={() => chooseSide('back')}>Back</button>
      </div></div>
      <div className="field"><span>Orientation</span><div className="segments orientation-segments" role="group" aria-label="Card orientation">
        <button type="button" aria-pressed={orientation === 'landscape'} onClick={() => chooseOrientation('landscape')} title="Landscape"><Icon name="landscape" /><span>Landscape</span></button>
        <button type="button" aria-pressed={orientation === 'portrait'} onClick={() => chooseOrientation('portrait')} title="Portrait"><Icon name="portrait" /><span>Portrait</span></button>
      </div></div>
      <label className="toggle-line"><Icon name="guide" /><span>Print guides</span><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /></label>
      {guides && <div className="guide-legend"><span><i className="legend-bleed" />2 mm bleed</span><span><i className="legend-safe" />3 mm safe area</span></div>}
    </section>
    <section className="panel-section template-section">
      <div className="section-heading"><h2>Starter templates</h2></div>
      <p className="muted">Start with a layout. Make it yours.</p>
      {templates.map((template, i) => <button className={'template-option template-' + (i % 3)} key={template.id} onClick={() => chooseTemplate(template.id)}>
        <span className="template-preview" aria-hidden="true"><i /><b /><em /></span>
        <span className="template-copy"><strong>{template.name}</strong><small>{template.description}</small></span>
      </button>)}
    </section>
  </aside>
}
