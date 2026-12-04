export type Orientation = 'landscape' | 'portrait'
export type CardSide = 'front' | 'back'
export type Frame = 'none' | 'circle' | 'rounded'
export type ShapeKind = 'rectangle' | 'circle' | 'line'
export type FabricRecord = Record<string, unknown>
export interface FabricDocument {
  version?: string
  objects: FabricRecord[]
  background?: string
}
export interface CardProject {
  version: 1
  name: string
  updatedAt: string
  orientation: Orientation
  front: FabricDocument
  back: FabricDocument
}
export interface CanvasObjectInfo {
  id: string
  name: string
  type: string
  locked: boolean
  left: number
  top: number
  width: number
  height: number
  angle: number
  opacity: number
  fill: string
  stroke: string
  strokeWidth: number
  text: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fontStyle: string
  textAlign: 'left' | 'center' | 'right'
  frame: Frame
}
export type ObjectPatch = Partial<Omit<CanvasObjectInfo, 'id' | 'type' | 'locked'>>
