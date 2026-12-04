import { app, BrowserWindow, dialog, ipcMain, protocol, session } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { randomUUID } from 'node:crypto';
import { open, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_PROJECT = 50 * 1024 * 1024;
const MAX_IMAGE = 16 * 1024 * 1024;
const MAX_PDF = 25 * 1024 * 1024;
const DEV_URL = 'http://127.0.0.1:5173/';
const packagedPath = join(__dirname, '../dist/index.html');
const rendererUrl = () => !app.isPackaged && process.argv.includes('--studio-dev')
  ? DEV_URL
  : pathToFileURL(packagedPath).href;
let studio: BrowserWindow | null = null;
let printing = false;
const PRINT_SCHEME = 'card-studio-print';
const PRINT_URL = `${PRINT_SCHEME}://job/card.html`;
protocol.registerSchemesAsPrivileged([{ scheme: PRINT_SCHEME, privileges: { standard: true, secure: true } }]);

function secureWindow(win: BrowserWindow) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.on('will-frame-navigate', (event) => event.preventDefault());
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 950,
    minWidth: 740,
    minHeight: 560,
    backgroundColor: '#0c1018',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  studio = win;
  secureWindow(win);
  win.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning', title: 'Unsaved project', message: 'Discard your unsaved card changes?',
      buttons: ['Keep editing', 'Discard changes'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (choice === 1) event.preventDefault(); // Overrides the renderer's unload cancellation.
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { if (studio === win) studio = null; });
  void win.loadURL(rendererUrl()).catch((error: unknown) => {
    if (!win.isDestroyed()) {
      dialog.showErrorBox('Could not open PVC ID Card Studio', error instanceof Error ? error.message : String(error));
      win.destroy();
    }
  });
}

function caller(event: IpcMainInvokeEvent): BrowserWindow {
  const win = studio;
  const frame = event.senderFrame;
  if (!win || win.isDestroyed() || event.sender !== win.webContents || !frame
    || frame !== win.webContents.mainFrame || frame.url !== rendererUrl()) {
    throw new Error('Untrusted card studio request.');
  }
  return win;
}

function fileName(input: unknown, extension: string): string {
  if (typeof input !== 'string') throw new Error('Invalid file name.');
  const base = basename(input.replace(/\\/g, '/')).replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-');
  const matchingExt = extname(base).slice(1).toLowerCase() === extension;
  const stem = (matchingExt ? base.slice(0, -extension.length - 1) : base)
    .slice(0, 100).replace(/^[.\s]+|[.\s]+$/g, '') || 'ID Card';
  return `${/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? '_' : ''}${stem}.${extension}`;
}

async function save(
  win: BrowserWindow, title: string, name: unknown, extension: string, contents: Buffer | string,
): Promise<boolean> {
  const response = await dialog.showSaveDialog(win, {
    title,
    defaultPath: fileName(name, extension),
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
  });
  if (response.canceled || !response.filePath) return false;
  // Complete the new file before replacing a previous design/export.
  const temporary = join(dirname(response.filePath), `.card-studio-${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, contents, { flag: 'wx', mode: 0o600 });
    await rename(temporary, response.filePath);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
  return true;
}

function boundedText(input: unknown): string {
  if (typeof input !== 'string' || input.length > MAX_PROJECT || Buffer.byteLength(input) > MAX_PROJECT) {
    throw new Error('Project exceeds the 50 MiB size limit.');
  }
  return input;
}

function decodeImage(dataUrl: unknown): { extension: 'png' | 'jpg'; contents: Buffer; dataUrl: string } {
  if (typeof dataUrl !== 'string' || dataUrl.length > Math.ceil(MAX_IMAGE * 4 / 3) + 64) {
    throw new Error('Image exceeds the 16 MiB size limit.');
  }
  const match = /^data:image\/(png|jpeg);base64,([a-z0-9+/]+={0,2})$/i.exec(dataUrl);
  if (!match || match[2].length % 4 !== 0) throw new Error('Expected a PNG or JPG image.');
  const extension = match[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  const contents = Buffer.from(match[2], 'base64');
  const signature = extension === 'png'
    ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    : [0xff, 0xd8, 0xff];
  if (contents.byteLength > MAX_IMAGE || !signature.every((byte, index) => contents[index] === byte)) {
    throw new Error('Invalid image data.');
  }
  return { extension, contents, dataUrl };
}

function decodePdf(input: unknown): Buffer {
  if (!(input instanceof Uint8Array) || input.byteLength > MAX_PDF) throw new Error('Invalid PDF data.');
  const bytes = Buffer.from(input);
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Invalid PDF signature.');
  return bytes;
}

function printSize(width: unknown, height: unknown): { width: number; height: number } {
  if (width === 85.6 && height === 53.98) return { width, height };
  if (width === 53.98 && height === 85.6) return { width, height };
  throw new Error('Invalid CR80 print size.');
}

async function print(win: BrowserWindow, front: unknown, back: unknown, w: unknown, h: unknown): Promise<boolean> {
  if (printing) throw new Error('A print job is already open.');
  const { width, height } = printSize(w, h);
  const pages = [decodeImage(front).dataUrl, decodeImage(back).dataUrl];
  printing = true;
  let hidden: BrowserWindow | undefined;
  const isolated = session.fromPartition('card-studio-print');
  let handlerInstalled = false;
  try {
    hidden = new BrowserWindow({
      parent: win, show: false,
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, javascript: false, backgroundThrottling: false, session: isolated },
    });
    secureWindow(hidden);
    const html = `<!doctype html><html><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
      <title>PVC ID Card Studio</title><style>
      @page { size: ${width}mm ${height}mm; margin: 0; }
      html, body { margin: 0; padding: 0; }
      img { display: block; width: ${width}mm; height: ${height}mm; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      img + img { break-before: page; page-break-before: always; }
      </style></head><body>${pages.map((src) => `<img alt="" src="${src}">`).join('')}</body></html>`;
    // Serve the document in memory: data URLs can exceed Chromium's URL size limit.
    isolated.protocol.handle(PRINT_SCHEME, (request) => request.url === PRINT_URL && request.method === 'GET'
      ? new Response(html, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } })
      : new Response(null, { status: 404 }));
    handlerInstalled = true;
    await hidden.loadURL(PRINT_URL);
    const target = hidden;
    return await new Promise<boolean>((resolve, reject) => {
      target.once('closed', () => resolve(false));
      target.webContents.print({
        silent: false,
        printBackground: true,
        margins: { marginType: 'none' },
        pageSize: { width: Math.round(width * 1000), height: Math.round(height * 1000) },
        scaleFactor: 100,
      }, (ok, reason) => {
        if (ok) resolve(true);
        else if (/cancel/i.test(reason)) resolve(false);
        else reject(new Error(reason || 'The printer did not accept the job.'));
      });
    });
  } finally {
    if (hidden && !hidden.isDestroyed()) hidden.destroy();
    if (handlerInstalled) isolated.protocol.unhandle(PRINT_SCHEME);
    printing = false;
  }
}

function registerHandlers() {
  ipcMain.handle('save-project', (event, name: unknown, json: unknown) => {
    const win = caller(event);
    const contents = boundedText(json);
    JSON.parse(contents);
    return save(win, 'Save ID card project', name, 'json', contents);
  });
  ipcMain.handle('load-project', async (event) => {
    const win = caller(event);
    const answer = await dialog.showOpenDialog(win, {
      title: 'Open ID card project',
      properties: ['openFile'],
      filters: [{ name: 'ID card project', extensions: ['json'] }],
    });
    if (answer.canceled || !answer.filePaths[0]) return null;
    const handle = await open(answer.filePaths[0], 'r');
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > MAX_PROJECT) throw new Error('Choose a project JSON file under 50 MiB.');
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of handle.createReadStream({ autoClose: false, end: MAX_PROJECT })) {
        if (!Buffer.isBuffer(chunk)) throw new Error('Invalid project data.');
        size += chunk.length;
        if (size > MAX_PROJECT) throw new Error('Project exceeds the 50 MiB size limit.');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks, size).toString('utf8');
    } finally {
      await handle.close();
    }
  });
  ipcMain.handle('save-image', (event, name: unknown, dataUrl: unknown) => {
    const win = caller(event);
    const { extension, contents } = decodeImage(dataUrl);
    return save(win, 'Export card image', name, extension, contents);
  });
  ipcMain.handle('save-pdf', (event, name: unknown, input: unknown) => {
    const win = caller(event);
    return save(win, 'Export print-ready PDF', name, 'pdf', decodePdf(input));
  });
  ipcMain.handle('print-card', (event, front: unknown, back: unknown, width: unknown, height: unknown) =>
    print(caller(event), front, back, width, height));
}

void app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on('will-download', (event) => event.preventDefault());
  registerHandlers();
  createWindow();
  app.on('activate', () => { if (!studio) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
