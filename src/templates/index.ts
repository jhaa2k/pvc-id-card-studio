import type { CardProject, FabricDocument, FabricRecord, Orientation } from '../types'
import { blankProject, getCardConfig } from '../utils/cardConfig'

export { blankProject }
type Category = 'corporate' | 'student' | 'event'
const themes = {
  corporate: { name: 'Corporate ID', description: 'A structured employee badge with a navy masthead and amber accent.', org: 'NORTHSTAR SYSTEMS', title: 'EMPLOYEE ID', person: 'Avery Morgan', role: 'Product Operations', id: 'EMP-00427', extra: 'CORPORATE ACCESS', dark: '#101f37', accent: '#ecc176', paper: '#f7f8fc' },
  student: { name: 'Student ID', description: 'An academic ID with an emerald header and enrollment details.', org: 'CEDAR VALLEY COLLEGE', title: 'STUDENT ID', person: 'Jamie Rivera', role: 'Visual Communication', id: 'STU-18062', extra: 'ACADEMIC YEAR 2026–27', dark: '#073c36', accent: '#72e1b7', paper: '#f0faf5' },
  event: { name: 'Event Pass', description: 'A high-contrast all-access pass with a violet and coral palette.', org: 'FUTURE / FORM', title: 'EVENT PASS', person: 'Taylor Quinn', role: 'Guest / General Admission', id: 'FF-00681', extra: 'ALL ACCESS • HALL A', dark: '#28184c', accent: '#ff947e', paper: '#f8f4ff' }
}

function createTemplate(id: Category, orientation: Orientation = 'landscape'): CardProject {
  const theme = themes[id]
  const { width: w, height: h } = getCardConfig(orientation)
  const isPortrait = orientation === 'portrait'
  const margin = isPortrait ? 60 : 72
  const photo = isPortrait ? 234 : 228
  const header = isPortrait ? 186 : 155
  const base = blankProject(orientation)
  const make = (type: string, name: string, props: FabricRecord): FabricRecord =>
    ({ type, name, id: crypto.randomUUID(), version: '5.3.0', originX: 'left', originY: 'top', ...props })
  const shape = (name: string, left: number, top: number, width: number, height: number, fill: string, rx = 0) =>
    make('rect', name, { left, top, width, height, fill, rx, ry: rx, strokeWidth: 0 })
  const text = (name: string, value: string, left: number, top: number, size: number, fill: string, bold = false) =>
    make('i-text', name, { text: value, left, top, fill, fontSize: size, fontFamily: 'Arial', fontWeight: bold ? 'bold' : 'normal', strokeWidth: 0 })
  const px = isPortrait ? (w - photo) / 2 : margin
  const py = header + (isPortrait ? 52 : 67)
  const tx = isPortrait ? margin : px + photo + 52
  const ty = isPortrait ? py + photo + 42 : py + 11
  const front: FabricDocument = {
    version: '5.3.0', background: theme.paper,
    objects: [
      shape('Masthead', 0, 0, w, header, theme.dark),
      shape('Accent rule', 0, header - 10, w, 10, theme.accent),
      text('Organization', theme.org, margin, 41, isPortrait ? 29 : 34, '#ffffff', true),
      text('Card category', theme.title, margin, 89, 23, theme.accent, true),
      shape('Photo placeholder', px, py, photo, photo, '#dfe5ed', 19),
      make('circle', 'Photo icon: head', { left: px + photo * .35, top: py + photo * .18, radius: photo * .15, fill: '#98a5b8', strokeWidth: 0 }),
      shape('Photo icon: silhouette', px + photo * .21, py + photo * .54, photo * .58, photo * .25, '#98a5b8', photo * .10),
      text('Name', theme.person, tx, ty, isPortrait ? 52 : 57, theme.dark, true),
      text('Role', theme.role, tx, ty + 83, isPortrait ? 28 : 35, '#435067'),
      shape('ID rule', tx, ty + 151, Math.min(390, w - tx - margin), 3, '#cbd2dd'),
      text('ID number', theme.id, tx, ty + 181, 28, theme.dark, true),
      shape('Footer band', 0, h - 108, w, 108, theme.dark),
      text('Footer label', theme.extra, margin, h - 68, 25, theme.accent, true)
    ]
  }
  const back: FabricDocument = {
    version: '5.3.0', background: theme.dark,
    objects: [
      shape('Back accent', 0, 0, w, 13, theme.accent),
      text('Organization', theme.org, margin, 65, isPortrait ? 36 : 45, '#ffffff', true),
      text('Back category', theme.title, margin, 137, 26, theme.accent, true),
      shape('Separator', margin, 207, w - margin * 2, 3, theme.accent),
      text('Notice', id === 'event' ? 'Keep this pass visible.' : 'If found, please return to:', margin, 255, isPortrait ? 30 : 36, '#ffffff', true),
      text('Return details', id === 'event' ? 'Registration desk\nValid for the event dates only.' : 'Administration office\n10 Cedar Avenue\ncontact@example.test', margin, 330, isPortrait ? 25 : 30, '#dce5fa'),
      text('ID number', theme.id, margin, h - 115, 31, theme.accent, true)
    ]
  }
  return { ...base, name: theme.name, front, back }
}

export const templates = (Object.keys(themes) as Category[]).map(id => ({
  id, name: themes[id].name, description: themes[id].description,
  create: (orientation: Orientation = 'landscape') => createTemplate(id, orientation)
}))
