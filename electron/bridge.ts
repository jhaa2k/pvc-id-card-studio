export interface CardStudioBridge {
  /** Returns false if the user cancels the native dialog. */
  saveProject(name: string, json: string): Promise<boolean>;
  loadProject(): Promise<string | null>;
  saveImage(name: string, dataUrl: string): Promise<boolean>;
  savePdf(name: string, data: Uint8Array): Promise<boolean>;
  printCard(front: string, back: string, widthMm: number, heightMm: number): Promise<boolean>;
}
