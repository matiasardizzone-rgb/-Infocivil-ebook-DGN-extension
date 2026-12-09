// md-limite.js — Tamaño máximo del Markdown (inicio y selección).
//
// Para modelos con contexto chico: el .md se recorta (quedan las
// actuaciones más recientes) o se divide en partes (ver aplicarLimite en
// src/lib/markdown.js). La elección se recuerda en este navegador.
// Copiado tal cual de Infocivil Ebook Lex100 (0.3.55).

const CLAVE_LIMITE = 'infocivilMdLimite';
const CLAVE_MODO = 'infocivilMdModo';

export function instalarLimite(selLimite, selModo, extras) {
  try {
    const l = localStorage.getItem(CLAVE_LIMITE), m = localStorage.getItem(CLAVE_MODO);
    if (l && [...selLimite.options].some(o => o.value === l)) selLimite.value = l;
    if (m && [...selModo.options].some(o => o.value === m)) selModo.value = m;
  } catch (e) { /* sin localStorage */ }
  const ver = () => {
    const con = Number(selLimite.value) > 0;
    selModo.hidden = !con;
    (extras || []).forEach(x => { if (x) x.hidden = !con; });
  };
  selLimite.addEventListener('change', () => { try { localStorage.setItem(CLAVE_LIMITE, selLimite.value); } catch (e) { /* nada */ } ver(); });
  selModo.addEventListener('change', () => { try { localStorage.setItem(CLAVE_MODO, selModo.value); } catch (e) { /* nada */ } });
  ver();
}

export function opcionesLimite(selLimite, selModo) {
  return { limite: Number(selLimite.value) || 0, modoLimite: selModo.value || 'recortar' };
}

// Nombre de cada parte: «… - parte 2 de 3.md».
export function nombreParte(nombre, k, n) {
  return n > 1 ? nombre.replace(/\.md$/, ' - parte ' + k + ' de ' + n + '.md') : nombre;
}

// Texto del estado con lo que hizo el límite.
export function resumenLimite(r) {
  if (r.textos && r.textos.length > 1) return ', en ' + r.textos.length + ' archivos';
  if (r.omitidas) return ', sin las ' + r.omitidas + ' más viejas por el límite de tamaño' + (r.recortadas ? ' y la última recortada' : '');
  if (r.recortadas) return ', la última recortada por el límite de tamaño';
  return '';
}

// Varias partes: van juntas en un ZIP («… - en 3 partes.zip»), cada una
// como «… - parte 1 de 3.md». Una sola: el .md como siempre.
// La tabla de correspondencias del seudonimizado NO va en el ZIP: se
// descarga aparte, porque el ZIP se puede compartir y la tabla no.
export function archivosMarkdown(r, nombreMd, crearZip) {
  const n = r.textos.length;
  if (n <= 1) return { nombre: nombreMd, datos: new Blob([new TextEncoder().encode(r.texto)], { type: 'text/markdown;charset=utf-8' }) };
  const archivos = r.textos.map((t, k) => ({ name: nombreParte(nombreMd, k + 1, n), data: new TextEncoder().encode(t) }));
  return { nombre: nombreMd.replace(/\.md$/, ' - en ' + n + ' partes.zip'), datos: crearZip(archivos) };
}
