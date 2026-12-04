import QRCode from 'qrcode'
import JsBarcode from 'jsbarcode'

export async function generateQrCode(value: string): Promise<string> {
  const data = value.trim()
  if (!data || data.length > 750) throw Error('QR codes need between 1 and 750 characters.')
  try {
    return await QRCode.toDataURL(data, { width: 420, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
  } catch {
    throw Error('Could not encode that QR value. Try shortening it.')
  }
}

export function generateBarcode(value: string): string {
  if (!value.trim() || value.length > 60 || !/^[\x20-\x7e]+$/.test(value)) throw Error('Code 128 needs 1 to 60 printable ASCII characters.')
  const canvas = document.createElement('canvas')
  try {
    JsBarcode(canvas, value, { format: 'CODE128', margin: 20, width: 3, height: 110, fontSize: 24, displayValue: true, background: '#ffffff' })
    return canvas.toDataURL('image/png')
  } catch {
    throw Error('Could not encode that Code 128 value.')
  }
}
