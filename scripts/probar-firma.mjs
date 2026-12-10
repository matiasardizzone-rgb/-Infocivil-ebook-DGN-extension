// probar-firma.mjs — Verifica la firma electrónica de un PDF con la misma
// lógica de la extensión (src/lib/firma.js), desde la consola:
//   node scripts/probar-firma.mjs "ruta\al\documento.pdf"
// Muestra solo datos técnicos de la firma (estado, integridad, firmante,
// fecha, rangos y posición del recuadro). No guarda nada.
// No poner PDF de expedientes reales dentro del repo.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const archivo = process.argv[2];
if (!archivo) { console.error('Uso: node scripts/probar-firma.mjs "ruta\\al\\documento.pdf"'); process.exit(1); }

// forge se carga como script clásico (igual que en la extensión).
const ctx = { console, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, setTimeout };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'vendor', 'forge.min.js'), 'utf8'), ctx);
globalThis.forge = ctx.forge;

const { verificarFirmaPDF } = await import(pathToFileURL(path.join(raiz, 'src', 'lib', 'firma.js')).href);
const bytes = fs.readFileSync(archivo);
const r = await verificarFirmaPDF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

const binStr = bytes.toString('latin1');
const recuadros = [...binStr.matchAll(/\/Subtype\s*\/Widget[\s\S]{0,400}?\/Rect\s*\[([^\]]+)\]/g)].map(m => m[1].trim());
const finDeFirma = [...binStr.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)].map(m => +m[3] + +m[4]);

console.log('Estado:  ', r.estado);
console.log('Detalle: ', r.detalle);
for (const [i, f] of (r.firmas || []).entries()) {
  console.log('— Firma ' + (i + 1) + ':', JSON.stringify(f, (k, v) => (typeof v === 'string' && v.length > 200 ? v.slice(0, 200) + '…' : v), 1));
}
console.log('Tamaño del PDF:', bytes.length, 'bytes; la(s) firma(s) cubren hasta:', finDeFirma.join(', ') || '—',
  finDeFirma.length && Math.max(...finDeFirma) < bytes.length ? '(hay ' + (bytes.length - Math.max(...finDeFirma)) + ' bytes agregados después de firmar)' : '');
console.log('Recuadros de firma (/Rect):', recuadros.join(' | ') || 'ninguno visible');
