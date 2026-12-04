import { create } from 'zustand'
import type { CardProject, CardSide, FabricDocument } from '../types'
import { blankProject } from '../utils/cardConfig'

interface DesignState {
  project: CardProject
  side: CardSide
  revision: number
  dirty: boolean
  guides: boolean
  setSide: (side: CardSide) => void
  setName: (name: string) => void
  setGuides: (guides: boolean) => void
  updateDocument: (document: FabricDocument) => void
  replaceProject: (project: CardProject, dirty?: boolean) => void
  updateOrientation: (project: CardProject) => void
  markSaved: (saved: CardProject) => void
}
export const useDesignStore = create<DesignState>((set) => ({
  project: blankProject(),
  side: 'front',
  revision: 0,
  dirty: false,
  guides: true,
  setSide: (side) => set({ side }),
  setName: (name) => set((state) => name === state.project.name ? state : ({ project: { ...state.project, name }, dirty: true })),
  setGuides: (guides) => set({ guides }),
  updateDocument: (document) => set((state) => ({ project: { ...state.project, [state.side]: document }, dirty: true })),
  replaceProject: (project, dirty = false) => set((state) => ({ project, dirty, side: 'front', revision: state.revision + 1 })),
  updateOrientation: (project) => set((state) => ({ project, dirty: true, revision: state.revision + 1 })),
  markSaved: (saved) => set((state) => state.project.front === saved.front && state.project.back === saved.back && state.project.name === saved.name && state.project.orientation === saved.orientation ? ({ project: saved, dirty: false }) : state),
}))
