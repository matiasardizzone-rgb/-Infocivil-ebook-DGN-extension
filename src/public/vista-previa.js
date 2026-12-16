// vista-previa.js — Globo de vista previa del PDF en el SCW.
//
// Copiado de Infocivil Ebook Lex100 (0.3.23, con la selección de texto de la
// 0.3.68); solo cambia el origen.
// Esta página va dentro de un <iframe> que arma el content script del
// SCW al dejar el mouse sobre el botón del documento de una actuación.
// En el recuadro de la firma se muestra el resultado de la verificación
// (firma.js) en lugar del "?" que trae dibujado el PDF (como Lex100 0.3.62). El content script le
// pasa el documento (en base64) con postMessage y acá se dibujan las
// fojas, una debajo de la otra, a medida que se llega con el scroll.

import { verificarFirmaPDF } from '../lib/firma.js';
import { recuadrosDeFirma, pintarSellos } from '../lib/sello-firma.js';

// Fuentes estándar propias de pdf.js: sin esto, las fuentes no incrustadas
// (típico de escritos hechos en Word, sobre todo en negrita) se dibujaban con
// las del sistema y salían caracteres raros, aunque al copiar el texto saliera
// bien. Con las fuentes de pdf.js se ve igual en Windows, macOS y Linux.
// Los CMaps de pdf.js no se incluyen: son para chino, japonés y coreano y no
// hacen falta para los escritos del fuero (como Lex100 0.3.65).
const OPCIONES_FUENTES = {
  useSystemFonts: false,
  standardFontDataUrl: chrome.runtime.getURL('vendor/pdfjs/standard_fonts/'),
};

(function () {
  'use strict';

  const ORIGEN_SCW = 'https://scw.pjn.gov.ar';
  pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('vendor/pdf.worker.min.js');

  const estado = document.getElementById('estado');
  const hojas = document.getElementById('hojas');
  let generacion = 0;
  let promesaFirma = Promise.resolve(null);

  function base64ABytes(b64) {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  async function dibujar(pdf, n, caja, gen) {
    if (caja.dataset.lista || gen !== generacion) return;
    caja.dataset.lista = '1';
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const ancho = caja.clientWidth;
    // Nítido también con el escalado de Windows o en Retina. El canvas se
    // dibuja con el ancho EXACTO en píxeles de pantalla y se muestra a ese
    // mismo tamaño: si sobraba o faltaba un píxel (redondeo), el navegador
    // reescalaba toda la foja y el texto se veía borroso.
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    const anchoPx = Math.round(ancho * dpr);
    const vp = page.getViewport({ scale: anchoPx / base.width });
    const c = document.createElement('canvas');
    c.width = anchoPx; c.height = Math.round(vp.height);
    c.style.width = (anchoPx / dpr) + 'px';
    c.style.height = (c.height / dpr) + 'px';
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const recuadros = await recuadrosDeFirma(page);
    if (recuadros.length) pintarSellos(c.getContext('2d'), vp, recuadros, await promesaFirma);
    if (gen !== generacion) return;
    caja.insertBefore(c, caja.firstChild);
    // Capa de texto para seleccionar y copiar (Ctrl+C o botón derecho).
    // Va a la escala de pantalla (sin la densidad): pdf.js 3.x dimensiona la
    // letra con --scale-factor. Si el PDF no tiene texto (escaneado), no hay
    // nada que seleccionar y la capa queda vacía.
    try {
      const escalaCss = ancho / base.width;
      const capa = document.createElement('div');
      capa.className = 'textLayer';
      capa.style.setProperty('--scale-factor', String(escalaCss));
      const contenido = ordenDeLectura(await page.getTextContent());
      await pdfjsLib.renderTextLayer({ textContentSource: contenido, container: capa, viewport: page.getViewport({ scale: escalaCss }) }).promise;
      if (gen !== generacion) return;
      // Bloque "de fin" como en el visor de pdf.js: mientras se selecciona
      // cubre los huecos entre renglones, así el mouse en un espacio vacío
      // no hace saltar la selección al principio o al final de la foja.
      const fin = document.createElement('div');
      fin.className = 'endOfContent';
      capa.append(fin);
      finDeCapa.set(capa, fin);
      capa.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        capa.classList.add('selecting');
        avisarSeleccion();
      });
      c.after(capa);
    } catch (e) { /* sin capa de texto: la foja se ve igual */ }
  }

  // pdf.js arma la capa de texto en el orden en que el PDF dibuja las
  // cosas, que no siempre es el de lectura: en los oficios DEO, por
  // ejemplo, primero van todos los rótulos («Tribunal:», «Expediente:»…) y
  // después los valores. Como el navegador selecciona en ese orden, al
  // pintar de arriba abajo quedaban partes sin pintar. Se reordena por
  // renglón (de arriba abajo) y dentro del renglón de izquierda a derecha,
  // y se marcan de nuevo los fines de renglón para que al copiar salgan
  // los saltos de línea. Si hay texto girado, se deja como viene.
  function ordenDeLectura(contenido) {
    const items = contenido.items.filter(it => it.transform && it.str !== '');
    if (!items.length || items.some(it => Math.abs(it.transform[1]) > 0.01 || Math.abs(it.transform[2]) > 0.01)) return contenido;
    const y = it => it.transform[5], x = it => it.transform[4];
    const alto = it => Math.abs(it.transform[3]) || it.height || 10;
    const porAltura = items.slice().sort((a, b) => y(b) - y(a) || x(a) - x(b));
    const renglones = [];
    for (const it of porAltura) {
      const r = renglones[renglones.length - 1];
      if (r && Math.abs(r.y - y(it)) <= Math.max(2, Math.min(r.alto, alto(it)) * 0.5)) r.items.push(it);
      else renglones.push({ y: y(it), alto: alto(it), items: [it] });
    }
    const ordenados = [];
    for (const r of renglones) {
      r.items.sort((a, b) => x(a) - x(b));
      r.items.forEach((it, i) => { it.hasEOL = i === r.items.length - 1; ordenados.push(it); });
    }
    return { ...contenido, items: ordenados };
  }

  // Al empezar a seleccionar se avisa al globo del SCW para que no se
  // cierre si el mouse sale del recuadro mientras se arrastra.
  let seleccionAvisada = false;
  function avisarSeleccion() {
    if (seleccionAvisada) return;
    seleccionAvisada = true;
    parent.postMessage({ infocivilVista: 'fijar' }, ORIGEN_SCW);
  }
  document.addEventListener('pointerup', () => {
    document.querySelectorAll('.textLayer.selecting').forEach(x => x.classList.remove('selecting'));
    rangoAnterior = null;
    // El bloque de fin vuelve a su lugar (al final de su capa).
    for (const capa of document.querySelectorAll('.textLayer')) {
      const fin = finDeCapa.get(capa);
      if (fin && fin.parentElement !== capa) capa.append(fin);
    }
  });

  // Mientras se arrastra, el bloque de fin se pone justo al lado del
  // extremo que se está moviendo de la selección (lo mismo que hace el
  // visor de pdf.js 4): la selección crece o se achica de a renglón sin
  // titilar ni saltar.
  const finDeCapa = new WeakMap();
  let rangoAnterior = null;
  document.addEventListener('selectionchange', () => {
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount) { rangoAnterior = null; return; }
    if (!document.querySelector('.textLayer.selecting')) return;
    const rango = sel.getRangeAt(0);
    const mueveInicio = rangoAnterior && (rango.compareBoundaryPoints(Range.END_TO_END, rangoAnterior) === 0 ||
      rango.compareBoundaryPoints(Range.START_TO_END, rangoAnterior) === 0);
    let ancla = mueveInicio ? rango.startContainer : rango.endContainer;
    if (ancla.nodeType === Node.TEXT_NODE) ancla = ancla.parentNode;
    const capa = ancla && ancla.parentElement && ancla.parentElement.closest('.textLayer');
    const fin = capa && finDeCapa.get(capa);
    if (fin && ancla !== fin && ancla.parentElement) {
      ancla.parentElement.insertBefore(fin, mueveInicio ? ancla : ancla.nextSibling);
    }
    rangoAnterior = rango.cloneRange();
  });

  async function mostrar(b64) {
    const gen = ++generacion;
    seleccionAvisada = false;
    hojas.innerHTML = '';
    estado.hidden = false;
    estado.textContent = '⏳ Dibujando…';
    let pdf;
    const bytes = base64ABytes(b64);
    // Copia para la verificación: pdf.js se queda con el buffer original.
    promesaFirma = verificarFirmaPDF(bytes.slice().buffer).catch(() => null);
    try {
      pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false, ...OPCIONES_FUENTES }).promise;
    } catch (e) {
      estado.textContent = 'No se pudo abrir este PDF: ' + (e && e.message || e);
      return;
    }
    if (gen !== generacion) return;
    estado.hidden = true;
    const ancho = Math.max(200, document.documentElement.clientWidth - 24);
    const primera = await pdf.getPage(1);
    const vp1 = primera.getViewport({ scale: 1 });
    const cajas = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const caja = document.createElement('div');
      caja.className = 'hoja';
      caja.style.width = ancho + 'px';
      // Alto provisorio con la proporción de la primera foja (se corrige al dibujar).
      caja.style.height = Math.round(ancho * vp1.height / vp1.width) + 'px';
      caja.dataset.n = String(n);
      const num = document.createElement('div');
      num.className = 'num';
      num.textContent = n + ' / ' + pdf.numPages;
      caja.appendChild(num);
      hojas.appendChild(caja);
      cajas.push(caja);
    }
    const obs = new IntersectionObserver(entradas => {
      entradas.forEach(e => {
        if (!e.isIntersecting) return;
        obs.unobserve(e.target);
        const caja = e.target;
        dibujar(pdf, +caja.dataset.n, caja, gen).then(() => {
          const c = caja.querySelector('canvas');
          if (c) caja.style.height = c.style.height;
        }).catch(() => {});
      });
    }, { rootMargin: '400px 0px' });
    cajas.forEach(caja => obs.observe(caja));
  }

  // Si el marco cambia de ancho (la ventana aparte se maximiza o pasa a otro
  // monitor) o de densidad de pantalla, se vuelve a dibujar: una foja
  // estirada o achicada por el navegador se ve borrosa.
  let ultimoB64 = null, anchoDibujado = 0, dprDibujado = 1, esperaAncho = null;
  window.addEventListener('resize', () => {
    clearTimeout(esperaAncho);
    esperaAncho = setTimeout(() => {
      const w = document.documentElement.clientWidth;
      if (ultimoB64 && anchoDibujado && (Math.abs(w - anchoDibujado) > 2 || (window.devicePixelRatio || 1) !== dprDibujado)) mostrar(ultimoB64);
    }, 300);
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGEN_SCW || !e.data || e.data.infocivilVista !== 'pdf') return;
    mostrar(e.data.b64);
  });
  const mostrarOriginal = mostrar;
  mostrar = function (b64) {   // eslint-disable-line no-func-assign
    ultimoB64 = b64;
    anchoDibujado = document.documentElement.clientWidth;
    dprDibujado = window.devicePixelRatio || 1;
    return mostrarOriginal(b64);
  };
  // Avisa que está lista para recibir el documento.
  parent.postMessage({ infocivilVista: 'listo' }, ORIGEN_SCW);
})();
