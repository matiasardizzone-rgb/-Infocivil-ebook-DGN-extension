// markdown.js — Exportar el expediente como Markdown (.md).
//
// Pensado para leerlo con un modelo de lenguaje: el expediente ordenado
// (carátula, partes, índice y cada actuación con su fecha, tipo y fojas) y
// el texto de cada documento sacado del PDF, sin el ruido que se repite en
// todas las hojas.
//
// Qué se limpia y qué no:
//   - Se quitan los renglones que se repiten en casi todas las hojas de un
//     mismo documento (membrete, pie): quedan una sola vez, en la primera.
//   - Se quitan los números de página sueltos («3», «Página 3 de 5»).
//   - NO se quita nada más: el texto de la firma («Firmado por…», «Fecha de
//     firma…»), las fechas y los cargos quedan como están en el documento.
//   - Las fojas escaneadas no tienen texto (no hay OCR): se marcan como tales.
//
// Usa el pdfjsLib global (vendor/pdf.min.js cargado en la página).
//
// Copiado de Infocivil Ebook Lex100 (0.3.55). Única diferencia: de dónde
// viene el expediente (opciones.origen) y la etiqueta de la fecha
// (opciones.etiquetaFecha), para que diga SCW en lugar de LEX100.

import { textoFojas } from './fojas.js';
import { crearSeudonimizador } from './seudonimizar.js';

const MIN_TEXTO_FOJA = 20; // menos que esto, se considera escaneada

function norm(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

// Renglones de una página: agrupa los trozos de texto por altura y los
// ordena de izquierda a derecha. Un salto vertical grande separa párrafos.
async function renglonesDePagina(page) {
  const tc = await page.getTextContent();
  const trozos = tc.items
    .filter(it => it.str && it.str.trim())
    .map(it => ({ x: it.transform[4], y: it.transform[5], alto: Math.abs(it.transform[3]) || it.height || 10, s: it.str }));
  if (!trozos.length) return [];
  trozos.sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const lineas = [];
  for (const t of trozos) {
    const ult = lineas[lineas.length - 1];
    if (ult && Math.abs(ult.y - t.y) <= Math.max(2, t.alto * 0.4)) {
      ult.trozos.push(t);
    } else {
      lineas.push({ y: t.y, alto: t.alto, trozos: [t] });
    }
  }
  // Un renglón con un hueco horizontal grande son dos cosas distintas (por
  // ejemplo, un pie a la izquierda y el número de página a la derecha): se
  // separan, así cada parte se reconoce sola.
  const salida = [];
  for (const l of lineas) {
    l.trozos.sort((a, b) => a.x - b.x);
    let texto = '';
    let finAnterior = null;
    const cerrar = () => { if (norm(texto)) salida.push({ y: l.y, alto: l.alto, texto: norm(texto) }); texto = ''; };
    for (const t of l.trozos) {
      if (texto && finAnterior !== null && t.x - finAnterior > t.alto * 4) cerrar();
      else if (texto && finAnterior !== null && t.x - finAnterior > 1 && !/\s$/.test(texto) && !/^\s/.test(t.s)) texto += ' ';
      texto += t.s;
      finAnterior = t.x + (t.s.length * t.alto * 0.45);
    }
    cerrar();
  }
  return salida;
}

function esNumeroDePagina(t) {
  return /^(p[áa]g(ina)?\.?\s*)?\d{1,4}(\s*(de|\/)\s*\d{1,4})?$/i.test(t) || /^-\s*\d{1,4}\s*-$/.test(t);
}

// Markdown no debe interpretar el texto del expediente como formato.
function escaparInicio(t) {
  return t.replace(/^([#>*+\-]|\d+\.)(\s)/, '\\$1$2');
}

// Texto de un documento, con el membrete y el pie una sola vez.
async function textoDeDocumento(bytes) {
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: true }).promise;
  try {
    const paginas = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      paginas.push(await renglonesDePagina(page));
      page.cleanup();
    }
    // Renglones repetidos en la mayoría de las hojas (solo si hay 3 o más).
    const repetidos = new Set();
    if (paginas.length >= 3) {
      const cuenta = new Map();
      paginas.forEach(p => new Set(p.map(l => l.texto)).forEach(t => cuenta.set(t, (cuenta.get(t) || 0) + 1)));
      cuenta.forEach((n, t) => { if (n >= Math.ceil(paginas.length * 0.6)) repetidos.add(t); });
    }
    const salida = [];
    let sinTexto = 0;
    paginas.forEach((lineas, i) => {
      const util = lineas.filter(l => !esNumeroDePagina(l.texto) && (i === 0 || !repetidos.has(l.texto)));
      if (util.map(l => l.texto).join('').length < MIN_TEXTO_FOJA) {
        sinTexto++;
        salida.push('*[Página ' + (i + 1) + ': escaneada, sin texto]*');
        return;
      }
      // Párrafos: un salto vertical bastante mayor que el interlineado
      // habitual de la página (simple, 1,5 o doble) los separa.
      const saltos = util.slice(1).map((l, k) => util[k].y - l.y).filter(d => d > 0.5).sort((a, b) => a - b);
      const habitual = saltos.length ? saltos[Math.floor(saltos.length / 2)] : 0;
      const parrafos = [];
      let actual = [];
      util.forEach((l, k) => {
        const prev = util[k - 1];
        const salto = prev ? prev.y - l.y : 0;
        const corte = habitual ? Math.max(habitual * 1.4, Math.max(prev ? prev.alto : 0, l.alto) * 1.2) : Math.max(prev ? prev.alto : 0, l.alto) * 1.6;
        if (prev && salto > corte && actual.length) { parrafos.push(actual); actual = []; }
        actual.push(l.texto);
      });
      if (actual.length) parrafos.push(actual);
      salida.push(parrafos.map(p => escaparInicio(p.join(' ').replace(/(\w)- (\w)/g, '$1$2'))).join('\n\n'));
    });
    return { texto: salida.join('\n\n'), paginas: paginas.length, sinTexto };
  } finally {
    pdf.destroy();
  }
}

function lineaPartes(intervinientes, seud) {
  if (seud) {
    // Solo los roles (y las personas jurídicas, que no se reemplazan).
    return (intervinientes || []).map(p => '- ' + seud.texto(norm(p.tipo || 'Parte') + ': ' + norm(p.nombre)));
  }
  return (intervinientes || []).map(p => {
    const letrados = (p.letrados || []).map(l => l.nombre).filter(Boolean);
    return '- **' + norm(p.tipo || 'Parte') + ':** ' + norm(p.nombre) + (letrados.length ? ' (letrado/a: ' + letrados.join(', ') + ')' : '');
  });
}

function encabezado(act, seud) {
  const desc = act.descripcion ? norm(act.descripcion) : '';
  return [textoFojas(act.fojas), act.fecha, act.tipo].filter(Boolean).join(' · ') + (desc ? ' — ' + (seud ? seud.texto(desc) : desc) : '');
}

// exp: { numero, caratula, intervinientes }

// Variante DGN: los archivos exportados no llevan enlaces al SCW.
const INCLUIR_ENLACES_SCW = false;
// actuaciones: [{ numero, tipo, descripcion, titulo, fecha, fojas, urlPublica, bytes, error }] en orden cronológico
export async function generarMarkdown(exp, actuaciones, opciones, onProgreso) {
  const o = opciones || {};
  const seud = o.seudonimizar ? crearSeudonimizador(exp) : null;
  const total = actuaciones.length;
  const lista = o.ultimas && o.ultimas < total ? actuaciones.slice(total - o.ultimas) : actuaciones;
  const partes = [];
  const titulo = norm(exp.numero) + (exp.caratula ? ' — ' + norm(exp.caratula) : '');
  partes.push('# ' + titulo); // se reemplaza más abajo, después de registrar
  partes.push('');
  partes.push('- **Exportado:** ' + new Date().toLocaleString('es-AR') + ' (' + (o.origen || 'Infocivil Ebook Lex100, desde LEX100') + ')');
  if (seud) partes.push('- **Seudonimizado:** las personas se reemplazaron por su rol (ACTOR, DEMANDADO 2, LETRADO/A DE ACTOR, PERSONA 1…) y los DNI, CUIL, domicilios, teléfonos y correos por marcas entre corchetes. Las personas jurídicas, los magistrados y los funcionarios se dejaron como están.');
  // Con «seleccion» (las actuaciones que eligió el usuario) cada una
  // conserva su número en el expediente completo, como en el PDF de
  // actuaciones seleccionadas.
  const sel = o.seleccion;
  const num = (a, i) => (sel && a.numero) ? a.numero : i + 1;
  partes.push('- **Actuaciones incluidas:** ' + lista.length +
    (sel ? ' (selección de ' + lista.length + ' de ' + sel.total + '; cada una conserva su número en el expediente completo)'
      : (lista.length < total ? ' (las últimas ' + lista.length + ' de ' + total + ')' : '')));
  partes.push('- **Orden:** cronológico, de la más vieja a la más nueva');

  // Primero se lee el texto de todos los documentos: para seudonimizar
  // hace falta recorrer el expediente entero antes de reemplazar (así un
  // testigo tiene el mismo seudónimo en todas las actuaciones).
  const textos = [];
  for (let i = 0; i < lista.length; i++) {
    const a = lista[i];
    if (onProgreso) onProgreso(i + 1, lista.length, a.titulo || a.tipo || '');
    if (!a.bytes) { textos.push({ aviso: '*[Documento no disponible: ' + (a.error || 'no se guardó') + ']*' }); continue; }
    try {
      const r = await textoDeDocumento(a.bytes);
      textos.push(r.sinTexto === r.paginas
        ? { aviso: '*[Documento escaneado, sin texto (' + r.paginas + (r.paginas === 1 ? ' página' : ' páginas') + ')]*', escaneado: true }
        : { texto: r.texto });
    } catch (e) {
      textos.push({ aviso: '*[No se pudo leer el texto: ' + (e && e.message || e) + ']*' });
    }
  }
  if (seud) {
    seud.registrar(titulo);
    lista.forEach(a => seud.registrar(a.descripcion || ''));
    textos.forEach(x => seud.registrar(x.texto));
  }

  const titulo2 = seud ? seud.texto(titulo) : titulo;
  partes[0] = '# ' + titulo2;
  const lp = lineaPartes(exp.intervinientes, seud);
  if (lp.length) { partes.push(''); partes.push('## Partes'); partes.push(''); partes.push(...lp); }
  let escaneadas = 0;
  const bloques = lista.map((a, i) => {
    const meta = [];
    if (a.fecha) meta.push('- **' + (o.etiquetaFecha || 'Fecha (LEX100)') + ':** ' + a.fecha);
    if (a.tipo) meta.push('- **Tipo:** ' + norm(a.tipo));
    if (textoFojas(a.fojas)) meta.push('- **Fojas:** ' + textoFojas(a.fojas).replace(/^fs\. /, ''));
    // DGN: sin enlace al SCW (en causas restringidas no le sirve a quien recibe el archivo).
    if (INCLUIR_ENLACES_SCW && a.urlPublica && !seud) meta.push('- **Original:** ' + a.urlPublica);
    const x = textos[i];
    if (x.escaneado) escaneadas++;
    const cuerpo = x.texto ? (seud ? seud.texto(x.texto) : x.texto) : x.aviso;
    const linea = num(a, i) + '. ' + encabezado(a, seud);
    return { numero: num(a, i), linea, cab: ['## ' + linea, '', ...meta, ''].join('\n'), cuerpo };
  });
  const textosSalida = aplicarLimite(partes, bloques, o.limite, o.modoLimite);
  return {
    texto: textosSalida.textos[0], textos: textosSalida.textos, omitidas: textosSalida.omitidas, recortadas: textosSalida.recortadas,
    tituloSeud: seud ? titulo2 : null, actuaciones: lista.length - textosSalida.omitidas, escaneadas,
    correspondencias: seud ? seud.tablaMarkdown(norm(exp.numero)) : null, seudonimos: seud ? seud.cantidad() : 0
  };
}

// ─── Límite de tamaño ──────────────────────────────────────────────────
// Para modelos con contexto chico (por ejemplo 16k tokens ≈ 55.000
// caracteres, de los que también salen el prompt y la respuesta), el .md
// puede tener un tamaño máximo en caracteres:
//   - «recortar»: quedan las actuaciones más recientes que entran (enteras;
//     si ni la última entra, se corta su texto) y se avisa cuáles quedaron
//     afuera;
//   - «partes»: se divide en varios .md, cada uno con carátula, partes e
//     índice propios; una actuación más larga que el límite se parte en
//     pedazos.
// Sin límite, el resultado es el de siempre.
const AVISO_CORTE = '\n\n*[… texto recortado por el límite de tamaño …]*';

function armar(cabecera, notas, bloques) {
  // Las notas van con los datos del encabezado, antes de «## Partes».
  const iPartes = cabecera.indexOf('## Partes');
  const cab = iPartes > 0 ? [...cabecera.slice(0, iPartes - 1), ...notas, ...cabecera.slice(iPartes - 1)] : [...cabecera, ...notas];
  const l = [...cab, '', '## Índice', ''];
  bloques.forEach(b => l.push(b.linea));
  bloques.forEach(b => { l.push('', '---', ''); l.push(b.cab + '\n' + b.cuerpo); });
  l.push('');
  return l.join('\n');
}

function largoBloque(b) { return b.linea.length + 1 + 6 + b.cab.length + 1 + b.cuerpo.length; }

function rango(bs) {
  if (!bs.length) return '';
  const a = bs[0].numero, z = bs[bs.length - 1].numero;
  return a === z ? String(a) : a + ' a ' + z;
}

// Corta un texto en pedazos de hasta «max» caracteres, en saltos de línea si se puede.
function pedazos(texto, max) {
  const out = [];
  let resto = texto;
  while (resto.length > max) {
    let corte = resto.lastIndexOf('\n', max);
    if (corte < max * 0.5) corte = resto.lastIndexOf(' ', max);
    if (corte < max * 0.5) corte = max;
    out.push(resto.slice(0, corte));
    resto = resto.slice(corte).replace(/^\s+/, '');
  }
  out.push(resto);
  return out;
}

export function aplicarLimite(cabecera, bloques, limite, modo) {
  const lim = Number(limite) || 0;
  const completo = armar(cabecera, [], bloques);
  if (!lim || completo.length <= lim) return { textos: [completo], omitidas: 0, recortadas: 0 };
  const margenNota = 260;
  const base = armar(cabecera, [], []).length + margenNota;

  if (modo === 'partes') {
    // Pedazos de las actuaciones que solas no entran.
    const disponible = Math.max(2000, lim - base);
    const piezas = [];
    for (const b of bloques) {
      if (largoBloque(b) <= disponible) { piezas.push(b); continue; }
      const max = Math.max(1000, disponible - b.cab.length - b.linea.length - 60);
      const ps = pedazos(b.cuerpo, max);
      ps.forEach((c, j) => piezas.push({
        numero: b.numero, linea: b.linea + ' (parte ' + (j + 1) + ' de ' + ps.length + ')',
        cab: b.cab.replace(/^## (.*)$/m, '## $1 (parte ' + (j + 1) + ' de ' + ps.length + ')'), cuerpo: c
      }));
    }
    const grupos = [];
    let actual = [], tam = base;
    for (const pz of piezas) {
      const t = largoBloque(pz);
      if (actual.length && tam + t > lim) { grupos.push(actual); actual = []; tam = base; }
      actual.push(pz); tam += t;
    }
    if (actual.length) grupos.push(actual);
    const n = grupos.length;
    const textos = grupos.map((g, k) => armar(cabecera,
      ['- **Parte ' + (k + 1) + ' de ' + n + ':** actuaciones ' + rango(g) + ' (el expediente se dividió para no pasar de ' + lim.toLocaleString('es-AR') + ' caracteres por archivo)'], g));
    return { textos, omitidas: 0, recortadas: bloques.filter(b => largoBloque(b) > disponible).length };
  }

  // «recortar»: las más recientes que entran, enteras.
  let elegidos = [], tam = base;
  for (let i = bloques.length - 1; i >= 0; i--) {
    const t = largoBloque(bloques[i]);
    if (tam + t > lim) break;
    elegidos.unshift(bloques[i]); tam += t;
  }
  let recortadas = 0;
  if (!elegidos.length && bloques.length) {
    // Ni la última entra: va cortada.
    const b = bloques[bloques.length - 1];
    const max = Math.max(500, lim - base - b.cab.length - b.linea.length - AVISO_CORTE.length - 20);
    elegidos = [{ ...b, cuerpo: b.cuerpo.slice(0, max) + AVISO_CORTE }];
    recortadas = 1;
  }
  const omitidos = bloques.slice(0, bloques.length - elegidos.length);
  const nota = '- **Límite de tamaño:** ' + lim.toLocaleString('es-AR') + ' caracteres. ' +
    (omitidos.length ? 'Quedaron afuera las ' + omitidos.length + ' actuaciones más viejas (' + rango(omitidos) + ')' : 'Están todas') +
    (recortadas ? '; la última está recortada' : '') + '.';
  return { textos: [armar(cabecera, [nota], elegidos)], omitidas: omitidos.length, recortadas };
}

// Nombres de los archivos que se descargan: número y carátula del
// expediente («CIV 1234-2025 - PEREZ, JUAN c GOMEZ, MARIA s DAÑOS.md»).
// El seudonimizado lleva la carátula ya seudonimizada («SEUDONIMIZADO -
// ACTOR c DEMANDADO s DAÑOS.md»): el nombre del archivo también viaja.
// La tabla de correspondencias sí lleva los datos reales (no se comparte).
export function nombresDeArchivo(exp, r, sufijo) {
  const limpiar = t => String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const real = limpiar([String(exp.numero || '').replace(/\//g, '-'), exp.caratula].filter(Boolean).join(' - ')).slice(0, 150) || 'expediente';
  const md = r.correspondencias
    ? limpiar('SEUDONIMIZADO - ' + String(r.tituloSeud || '').replace(/^\[EXPEDIENTE\]\s*—?\s*/, '')).slice(0, 150)
    : real;
  return { md: md + (sufijo || '') + '.md', correspondencias: real + ' - correspondencias (NO COMPARTIR).md' };
}
