// manual.js — Buscador del manual de uso (src/public/manual.html).
// En la extensión va en un archivo aparte: las páginas de una extensión no
// permiten scripts dentro del HTML. En el portal se publica todo junto en un
// solo archivo (manual-ebook.html).
/* Buscador del manual: filtra las secciones por palabra o tema, sin
   distinguir acentos ni mayúsculas, y resalta lo encontrado. Cada sección
   tiene palabras clave en data-temas («pdf» → Exportar, etc.). */
(function () {
  'use strict';
  var campo = document.getElementById('buscar');
  var caja = document.getElementById('resultados');
  var secciones = Array.prototype.slice.call(document.querySelectorAll('main section'));
  var temporizador = null;

  function normalizar(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  var LETRAS = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòö]', u: '[uúùü]', n: '[nñ]' };
  function patron(palabra) {
    return palabra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeioun]/g, function (c) { return LETRAS[c]; });
  }

  function limpiarResaltado() {
    var marcas = document.querySelectorAll('mark.hallazgo');
    for (var i = 0; i < marcas.length; i++) {
      var m = marcas[i], padre = m.parentNode;
      padre.replaceChild(document.createTextNode(m.textContent), m);
      padre.normalize();
    }
  }

  function resaltar(seccion, re) {
    var andador = document.createTreeWalker(seccion, NodeFilter.SHOW_TEXT, null);
    var nodos = [], n;
    while ((n = andador.nextNode())) { if (n.nodeValue.trim()) nodos.push(n); }
    nodos.forEach(function (nodo) {
      var texto = nodo.nodeValue;
      re.lastIndex = 0;
      if (!re.test(texto)) return;
      re.lastIndex = 0;
      var frag = document.createDocumentFragment(), ultimo = 0, m;
      while ((m = re.exec(texto))) {
        if (m.index > ultimo) frag.appendChild(document.createTextNode(texto.slice(ultimo, m.index)));
        var marca = document.createElement('mark');
        marca.className = 'hallazgo';
        marca.textContent = m[0];
        frag.appendChild(marca);
        ultimo = m.index + m[0].length;
        if (!m[0].length) re.lastIndex++;
      }
      if (ultimo < texto.length) frag.appendChild(document.createTextNode(texto.slice(ultimo)));
      nodo.parentNode.replaceChild(frag, nodo);
    });
  }

  function buscar() {
    limpiarResaltado();
    var consulta = normalizar(campo.value).trim();
    var palabras = consulta.split(/\s+/).filter(function (p) { return p.length >= 2; });
    if (!palabras.length) {
      document.body.classList.remove('buscando');
      secciones.forEach(function (s) { s.classList.remove('oculta'); });
      caja.hidden = true;
      return;
    }
    document.body.classList.add('buscando');
    var re = new RegExp(palabras.map(patron).join('|'), 'gi');
    var halladas = [];
    secciones.forEach(function (s) {
      var todo = normalizar(s.textContent + ' ' + (s.getAttribute('data-temas') || ''));
      var esta = palabras.every(function (p) { return todo.indexOf(p) !== -1; });
      s.classList.toggle('oculta', !esta);
      if (esta) { halladas.push(s); resaltar(s, re); }
    });
    var html = '<div class="caja">';
    if (halladas.length) {
      html += '<strong>' + halladas.length + (halladas.length === 1 ? ' sección' : ' secciones') + '</strong> con «' +
        campo.value.trim().replace(/[&<>"]/g, '') + '»: ';
      html += halladas.map(function (s) {
        return '<a href="#' + s.id + '">' + s.querySelector('h2').textContent.replace(/^\d+\.\s*/, '') + '</a>';
      }).join('');
    } else {
      html += 'No se encontró «' + campo.value.trim().replace(/[&<>"]/g, '') + '». Probá con otra palabra, por ejemplo «pdf», «firma», «respaldo» o «novedades».';
    }
    html += '<button type="button" id="limpiar">Ver todo el manual</button></div>';
    caja.innerHTML = html;
    caja.hidden = false;
    document.getElementById('limpiar').addEventListener('click', function () { campo.value = ''; buscar(); campo.focus(); });
  }

  // Enter no envía el formulario (no hay a dónde enviarlo).
  document.getElementById('formBuscar').addEventListener('submit', function (e) { e.preventDefault(); });
  campo.addEventListener('input', function () {
    clearTimeout(temporizador);
    temporizador = setTimeout(buscar, 200);
  });
  campo.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { campo.value = ''; buscar(); }
    if (e.key === 'Enter') {
      var primera = document.querySelector('main section:not(.oculta)');
      if (primera) primera.scrollIntoView({ behavior: 'smooth' });
    }
  });
})();
