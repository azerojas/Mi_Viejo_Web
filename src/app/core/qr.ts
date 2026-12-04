/** Matriz de un código QR (módulos oscuros). El generador se descarga solo cuando hace falta. */
export async function qrMatrix(text: string): Promise<{ count: number; dark: (row: number, col: number) => boolean }> {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return { count: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) };
}
