// vista-previa.js — Globo de vista previa del PDF en el SCW.
//
// Copiado de Infocivil Ebook Lex100 (0.3.23); solo cambia el origen.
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
    const escala = ancho / base.width;
    // Nítido también con el escalado de Windows o en Retina.
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    const vp = page.getViewport({ scale: escala * dpr });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const recuadros = await recuadrosDeFirma(page);
    if (recuadros.length) pintarSellos(c.getContext('2d'), vp, recuadros, await promesaFirma);
    if (gen !== generacion) return;
    caja.insertBefore(c, caja.firstChild);
  }

  async function mostrar(b64) {
    const gen = ++generacion;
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
          if (c) caja.style.height = Math.round(ancho * c.height / c.width) + 'px';
        }).catch(() => {});
      });
    }, { rootMargin: '400px 0px' });
    cajas.forEach(caja => obs.observe(caja));
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGEN_SCW || !e.data || e.data.infocivilVista !== 'pdf') return;
    mostrar(e.data.b64);
  });
  // Avisa que está lista para recibir el documento.
  parent.postMessage({ infocivilVista: 'listo' }, ORIGEN_SCW);
})();
