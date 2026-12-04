import type { SVGProps } from 'react'

const paths = {
  card: 'M3 6h18v12H3z M7 10h4v4H7z M14 10h4m-4 4h4',
  plus: 'M12 5v14M5 12h14',
  folder: 'M3 19V5h7l2 3h9v11z',
  save: 'M5 3h12l3 3v15H4V3z M7 3v6h9V3 M8 21v-8h8v8',
  download: 'M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4',
  print: 'M7 8V3h10v5 M7 17H3V8h18v9h-4 M7 13h10v8H7z M17 11h1',
  text: 'M4 7V4h16v3 M12 4v16 M8 20h8',
  image: 'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h.1',
  square: 'M5 5h14v14H5z',
  circle: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16z',
  line: 'M4 19 19 4',
  qr: 'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M13 13h3v3h-3z M20 13v3 M17 20h4 M13 20h1',
  barcode: 'M3 5v14 M6 5v14 M10 5v14 M12 5v14 M16 5v14 M19 5v14 M21 5v14',
  chevron: 'm7 10 5 5 5-5',
  layers: 'm12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  forward: 'M12 18V6m-5 5 5-5 5 5',
  backward: 'M12 6v12m-5-5 5 5 5-5',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2',
  unlock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 7-2 M12 15v2',
  trash: 'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  settings: 'M4 7h16M4 17h16M9 4v6M15 14v6',
  check: 'm5 12 4 4 10-10',
  close: 'm5 5 14 14M5 19 19 5',
  portrait: 'M7 3h10v18H7z',
  landscape: 'M3 7h18v10H3z',
  guide: 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M12 7v10M7 12h10',
  pointer: 'm5 3 14 9-7 1-3 7-4-17z',
} as const

export type IconName = keyof typeof paths
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]} /></svg>
}
