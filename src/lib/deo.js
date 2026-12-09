// deo.js — Colores y reconocimiento de DEO (interno, entre dependencias del
// PJN) y DEOX (externo, con organismos: bancos, registros, ANSES…).
//
// Los mismos dos colores en el tablero del inicio (avisos y recuadros de las
// bandejas) y, dentro del expediente, en las filas de Actuaciones.
//
// Solo se marca el movimiento del oficio (tipo «DEO»: envío o recepción), no
// el proveído que lo ordena: un «LÍBRESE DEOX…» o «DEOX REITERATORIO…» en
// Despachos o en Actuaciones queda sin marcar (criterio de SYTEC, 20/11/2026).
//
// En Actuaciones el tipo es «DEO» para los dos; se distinguen así:
//   - código DEOX: «Envio DEO a Entidad Externa: …»
//   - código A400: oficio del art. 400 CPCCN (lo libra el letrado a un organismo)
//   - «Se recibio DEO: … - 60000020152 - BANCO …»: el origen es un organismo
//     externo (código de 11 dígitos que empieza con 6)
// Lo demás es DEO interno (por ejemplo, del Registro de Juicios Universales).
//
// Script clásico: deja todo en globalThis.InfocivilDeo.

(function () {
  'use strict';
  const COLORES = {
    deo: { fuerte: '#6a3fb5', suave: '#f1ebfb', borde: '#d3c2f0', texto: '#4b2a8a', titulo: 'DEO' },
    deox: { fuerte: '#00897b', suave: '#e3f4f1', borde: '#b5ded7', texto: '#00695c', titulo: 'DEOX' }
  };

  // Fila de Actuaciones: tipo, código y descripción.
  function clasificarActuacion(tipo, codigo, descripcion) {
    if (!/^DEO\b/i.test((tipo || '').trim())) return null;
    const cod = (codigo || '').trim().toUpperCase();
    const desc = descripcion || '';
    if (cod === 'DEOX' || cod === 'A400' || /Entidad Externa/i.test(desc) || /\b6\d{10}\b/.test(desc)) return 'deox';
    return 'deo';
  }

  // Texto de una celda o fila sin la etiqueta DEO/DEOX que pone la propia
  // extensión. Si se la incluye, una descripción que empieza con «DEOX…»
  // queda «DEOXDEOX…», deja de reconocerse, se desmarca, se vuelve a marcar…
  // y la fila parpadea sin parar.
  function textoSinEtiqueta(el) {
    if (!el) return '';
    const copia = el.cloneNode(true);
    copia.querySelectorAll('.infocivil-deo-etiqueta, script, style').forEach(x => x.remove());
    return copia.textContent.replace(/\s+/g, ' ').trim();
  }

  // Marca una fila: raya a la izquierda, etiqueta en la celda indicada y,
  // si la fila no tiene otro color (el de la parte), un fondo suave.
  function marcarFila(tr, clase, celdaEtiqueta) {
    // Ya marcada igual: no se toca (evita volver a disparar el observador de la página).
    if (clase && tr.dataset.infocivilDeo === clase && (!celdaEtiqueta || celdaEtiqueta.querySelector('.infocivil-deo-etiqueta')) &&
        [...tr.cells].every(td => td.style.backgroundColor)) return;
    if (!clase && !tr.dataset.infocivilDeo) return;
    const viejo = tr.querySelector('.infocivil-deo-etiqueta');
    if (viejo) viejo.remove();
    const celdas = [...tr.cells];
    if (!clase) {
      if (tr.dataset.infocivilDeo) {
        if (celdas[0]) celdas[0].style.boxShadow = '';
        celdas.forEach(td => { if (td.dataset.infocivilDeoFondo) { td.style.backgroundColor = ''; delete td.dataset.infocivilDeoFondo; } });
        delete tr.dataset.infocivilDeo;
      }
      return;
    }
    const c = COLORES[clase];
    tr.dataset.infocivilDeo = clase;
    if (celdas[0]) celdas[0].style.boxShadow = 'inset 4px 0 0 ' + c.fuerte;
    celdas.forEach(td => {
      if (!td.style.backgroundColor || td.dataset.infocivilDeoFondo) {
        td.style.backgroundColor = c.suave;
        td.dataset.infocivilDeoFondo = '1';
      }
    });
    if (celdaEtiqueta) {
      const s = document.createElement('span');
      s.className = 'infocivil-deo-etiqueta';
      s.textContent = c.titulo;
      s.title = clase === 'deox' ? 'DEOX: oficio electrónico con un organismo externo' : 'DEO: oficio electrónico interno del PJN';
      s.style.cssText = 'display:inline-block;margin-right:6px;padding:0 6px;border-radius:8px;font:bold 10px/16px Arial,sans-serif;' +
        'color:#fff;background:' + c.fuerte + ';vertical-align:middle';
      celdaEtiqueta.insertBefore(s, celdaEtiqueta.firstChild);
    }
  }

  globalThis.InfocivilDeo = { COLORES, clasificarActuacion, marcarFila, textoSinEtiqueta };
})();
