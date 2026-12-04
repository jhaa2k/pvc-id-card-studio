# PVC ID Card Studio

An offline Windows and macOS editor for employee IDs, student IDs, and event passes. It uses Electron, React 18, TypeScript, Fabric.js 5, Zustand, and Vite. Projects, photos, logos, and code payloads stay on the computer. No account or online service is needed to use the installed app.

## Start developing

Use Node.js 22.12 or newer and npm. The initial install and packaging need an internet connection to fetch dependencies and the Electron runtime.

```sh
npm install
npm run electron:dev
```

Run `npm run dev` for the browser-only editor. Open the URL Vite prints. In browser mode, **Open** uses a file picker, saves and exports use downloads, and printing uses the browser print dialog.

## Design, export, and print

1. Start with **Corporate ID**, **Student ID**, **Event Pass**, or a blank card. Choose Landscape or Portrait before placing artwork.
2. Edit text, add a local photo or logo, and place shapes, QR codes, or Code 128 barcodes. Use **Properties** to style the selected object and **Layers** to reorder, lock, or delete it.
3. Switch **Front / Back** freely. Both sides remain in the session; save a local project JSON before closing the app. Keep the JSON private when it contains actual personal information.
4. Export **PNG** or **JPG** for the active side, or **PDF** for a two-page file with the front first. The bleed and safe-area guides are editor aids and are not printed or exported.
5. For direct printing, select the PVC card printer and its **CR80 / ISO ID-1** media profile. Use actual size / 100%, disable fit-to-page and border headers, and choose the driver's duplex setting or print one side and refeed as appropriate. Check orientation and measure a test print before running a batch. The printer and driver determine duplex, edge-to-edge margins, and alignment.

### Dimensions

| Setting | Landscape | Portrait |
|---|---:|---:|
| Exact CR80 trim and PDF page | 85.60 × 53.98 mm | 53.98 × 85.60 mm |
| Requested editor/export grid | 1016 × 648 px | 648 × 1016 px |
| Bleed guide | 2 mm outside trim | 2 mm outside trim |
| Safe guide | 3 mm inside trim | 3 mm inside trim |

The requested pixel grid is retained for raster exports tagged at 300 DPI. Exact CR80 converted at exactly 300 pixels per inch would round to about **1011 × 638 px**, not 1016 × 648 px. Use the PDF or direct print path for exact physical dimensions; PDF embeds the full raster grid on a correctly sized page. The Canvas uses CSS to fit the viewport without changing its design or export resolution.

## Build installers

```sh
npm run electron:build
```

Run on **Windows** for the NSIS `.exe`, or on **macOS** for the `.dmg`. The GitHub Actions workflow builds both on their respective runners and makes packages available as workflow artifacts. In a private repository, use **Actions → Build desktop installers → Run workflow** when you want to use your Actions allowance. Development and CI installers do not include production signing credentials. Distributing publicly on macOS generally requires a Developer ID certificate and notarization; on Windows, signing helps avoid SmartScreen warnings. Driver behavior must be confirmed with the intended printer.

## Project layout

```text
electron/                  Electron main process, typed preload, native dialogs and print
src/
  components/              Canvas, Toolbar, SidePanel, PropertiesPanel, LayerPanel
  store/                   Zustand editor state
  templates/               Corporate, Student, and Event card designs
  types/                   Shared project and editor types
  utils/                   Card sizes, encoders, and file/export routines
  App.tsx                  Editor surface and design workflow
  index.css                Desktop and compact-screen dark theme
  main.tsx                 React entry point
.github/workflows/         Host-native installer builds
```
