import type { CardStudioBridge } from '../electron/bridge';

declare global {
  interface Window {
    readonly cardStudio?: CardStudioBridge;
  }
}

export {};
