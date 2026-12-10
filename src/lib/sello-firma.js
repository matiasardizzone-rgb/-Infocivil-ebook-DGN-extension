// sello-firma.js — Sello con el resultado de la verificación de la firma,
// dibujado sobre el recuadro de la firma en la foja.
//
// El recuadro de la firma ("Signature Not Verified" con el ? amarillo) es un
// dibujo que trae el PDF: Adobe Reader lo reemplaza por un tilde o una cruz
// según valide la firma, pero pdf.js lo muestra tal cual, siempre con el ?.
// Acá se tapa ese recuadro y se pone el resultado de firma.js: firmante,
// fecha y si la firma es válida.

// Recuadros de firma de una página (campos /Sig visibles), en coordenadas del PDF.
export async function recuadrosDeFirma(page) {
  let anotaciones;
  try { anotaciones = await page.getAnnotations({ intent: 'display' }); } catch (_) { return []; }
  return anotaciones
    .filter(a => a.fieldType === 'Sig' && Array.isArray(a.rect))
    .map(a => a.rect)
    .filter(r => Math.abs(r[2] - r[0]) > 20 && Math.abs(r[3] - r[1]) > 8);
}

// Fecha como la escribe el firmador del PJN: "2026.12.09 09:16:40 ART"
// (hora de Buenos Aires).
function fechaFirma(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  try {
    const partes = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(d).map(x => [x.type, x.value]));
    return partes.year + '.' + partes.month + '.' + partes.day + ' ' + partes.hour + ':' + partes.minute + ':' + partes.second + ' ART';
  } catch (_) {
    return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  }
}

// Estado del sello, con los mismos símbolos que Adobe Reader:
// tilde verde (válida), cruz roja (no válida), ? amarillo (no verificada).
export function estadoSello(resultado, firma) {
  if (!resultado || !firma) return { simbolo: 'duda', titulo: 'Verificando firma…' };
  if (firma.integridad === 'alterado') return { simbolo: 'cruz', titulo: 'Firma no válida: documento modificado' };
  if (!firma.cadenaOk) return { simbolo: 'duda', titulo: 'Firma no verificada' };
  return { simbolo: 'tilde', titulo: 'Firma válida' };
}

// Símbolos dibujados (no con fuentes, para que salgan iguales en todos los equipos).
function dibujarSimbolo(ctx, tipo, cx, cy, t) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (tipo === 'tilde') {
    const trazo = () => { ctx.beginPath(); ctx.moveTo(cx - t * 0.42, cy + t * 0.02); ctx.lineTo(cx - t * 0.12, cy + t * 0.34); ctx.lineTo(cx + t * 0.45, cy - t * 0.42); ctx.stroke(); };
    ctx.strokeStyle = '#0b3d12'; ctx.lineWidth = t * 0.26; trazo();
    ctx.strokeStyle = '#21a336'; ctx.lineWidth = t * 0.17; trazo();
  } else if (tipo === 'cruz') {
    const trazo = () => { ctx.beginPath(); ctx.moveTo(cx - t * 0.35, cy - t * 0.35); ctx.lineTo(cx + t * 0.35, cy + t * 0.35); ctx.moveTo(cx + t * 0.35, cy - t * 0.35); ctx.lineTo(cx - t * 0.35, cy + t * 0.35); ctx.stroke(); };
    ctx.strokeStyle = '#5c0b0b'; ctx.lineWidth = t * 0.24; trazo();
    ctx.strokeStyle = '#d62b2b'; ctx.lineWidth = t * 0.15; trazo();
  } else {
    ctx.font = 'bold ' + (t * 0.95).toFixed(1) + 'px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = t * 0.07; ctx.strokeStyle = '#6b5a00'; ctx.fillStyle = '#f2d000';
    ctx.strokeText('?', cx, cy); ctx.fillText('?', cx, cy);
  }
  ctx.restore();
}

// Corta el texto en renglones que entren en el ancho dado.
function renglones(ctx, texto, ancho) {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const out = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? actual + ' ' + p : p;
    if (actual && ctx.measureText(prueba).width > ancho) { out.push(actual); actual = p; } else actual = prueba;
  }
  if (actual) out.push(actual);
  return out;
}

// Dibuja los sellos sobre un canvas ya renderizado por pdf.js.
// recuadros: de recuadrosDeFirma(page); viewport: el usado para dibujar el canvas;
// resultado: el de verificarFirmaPDF (o null mientras se verifica).
export function pintarSellos(ctx, viewport, recuadros, resultado) {
  if (!recuadros.length) return;
  if (resultado && (resultado.estado === 'sin_firma' || resultado.estado === 'error' || resultado.estado === 'no_detectable')) return;
  const firmas = (resultado && resultado.firmas) || [];
  recuadros.forEach((rect, i) => {
    // Si hay tantas firmas como recuadros se aparean en orden; si no, la primera.
    const firma = firmas.length === recuadros.length ? firmas[i] : firmas[0];
    const e = estadoSello(resultado, firma);
    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(rect);
    const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
    const fuente = px => px.toFixed(1) + 'px Arial, Helvetica, sans-serif';
    ctx.save();
    // Se tapa el dibujo del PDF ("Signature Not Verified" con el ?).
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4); // con margen: que no quede el borde del dibujo original
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#000000';
    // Renglones del firmante, como en el PDF.
    const lineas = [];
    let tam = h * 0.17;
    const margen = w * 0.02;
    for (let intento = 0; intento < 6; intento++) {
      ctx.font = fuente(tam);
      lineas.length = 0;
      if (firma && firma.firmante) lineas.push(...renglones(ctx, 'Digitally signed by ' + firma.firmante, w - 2 * margen));
      const f = firma && fechaFirma(firma.fechaFirma);
      if (f) lineas.push(...renglones(ctx, 'Date: ' + f, w - 2 * margen));
      if (lineas.length * tam * 1.05 <= h * 0.68) break;
      tam *= 0.88;
    }
    // Título arriba, un poco más grande (como Adobe Reader).
    let tamTitulo = Math.min(h * 0.24, tam * 1.35);
    ctx.font = fuente(tamTitulo);
    const anchoTitulo = ctx.measureText(e.titulo).width;
    if (anchoTitulo > w - margen) { tamTitulo *= (w - margen) / anchoTitulo; ctx.font = fuente(tamTitulo); }
    // Símbolo al lado del título, sin pisar ningún texto: en la foja el
    // recuadro es chico y, superpuesto, tapaba el nombre del firmante.
    const anchoFinal = ctx.measureText(e.titulo).width;
    const t = Math.max(4, Math.min(tamTitulo * 1.7, h * 0.35, w - anchoFinal - margen));
    dibujarSimbolo(ctx, e.simbolo, x + anchoFinal + t * 0.75, y + tamTitulo * 0.5, t);
    const yTexto = y + Math.max(tamTitulo * 1.3, tamTitulo * 0.5 + t * 0.55);
    ctx.fillStyle = '#000000';
    ctx.font = fuente(tamTitulo);
    ctx.fillText(e.titulo, x, y);
    ctx.font = fuente(tam);
    let yy = yTexto;
    for (const l of lineas) { ctx.fillText(l, x + margen, yy); yy += tam * 1.05; }
    ctx.restore();
  });
}
