import { contextBridge, ipcRenderer } from 'electron';
import type { CardStudioBridge } from './bridge';

const api: CardStudioBridge = {
  saveProject: (name, json) => ipcRenderer.invoke('save-project', name, json),
  loadProject: () => ipcRenderer.invoke('load-project'),
  saveImage: (name, dataUrl) => ipcRenderer.invoke('save-image', name, dataUrl),
  savePdf: (name, data) => ipcRenderer.invoke('save-pdf', name, data),
  printCard: (front, back, widthMm, heightMm) => ipcRenderer.invoke('print-card', front, back, widthMm, heightMm),
};

contextBridge.exposeInMainWorld('cardStudio', Object.freeze(api));
