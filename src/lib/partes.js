// partes.js — De qué parte es cada actuación, para pintarla con un color.
//
// Se usa en dos lugares:
//   - content script de LEX100 (tabla de actuaciones del expediente),
//   - lector (índice de actuaciones de biblioteca.html).
// Es un script clásico (no módulo) que deja todo en globalThis.InfocivilPartes,
// para poder cargarlo igual en los dos.
//
// Datos de LEX100 (ver docs/RELEVAMIENTO-LEX100.md, hallazgo 7):
//   - Pestaña Intervinientes: cada parte (ACTOR, DEMANDADO, CIT EN GARANTIA,
//     MEDIADOR…) con sus letrados y el CUIL de cada uno.
//   - Escrito web: la descripción termina en
//     «[27/06/2024 14:44 - Web-CECILIA INES JIMENEZ(27125889153)]».
//   - Escrito en papel: «LOPEZ [02/08/2024 10:26]» (solo un nombre).
//   - Despachos, notificaciones y movimientos: juzgado o trámite → sin color.

(function () {
  'use strict';

  // Roles y colores de fondo (suaves, para que el texto se lea bien).
  // Cuando hay varias partes del mismo rol (dos demandados, tres actores…),
  // cada una toma un tono distinto de «tonos», en el orden de Intervinientes:
  // la primera siempre el color base, la segunda el segundo tono, etc.
  const TONOS = {
    actora: ['#dbe8fb', '#a9c7f0', '#eef4fd', '#86afe6'],
    demandada: ['#fde3cf', '#f5c095', '#fff1e6', '#eaa56d'],
    citada: ['#dcf2df', '#b1e0b8', '#eef9f0', '#8fd09a'],
    mediador: ['#d4f1f4', '#a8e2e8'],
    auxiliar: ['#ece0f7', '#d6c1ef'],
    fiscal: ['#f8d7d7', '#f0b3b3'],
    letradoPropio: ['#fff4c2', '#ffe78a']
  };
  const ROLES = [
    { clave: 'actora', titulo: 'Actora', color: '#dbe8fb',
      re: /^(ACTOR|ACTORA|ACTORES|EJECUTANTE|PETICIONANTE|REQUIRENTE|SOLICITANTE|DENUNCIANTE|INCIDENTISTA|RECURRENTE)\b/ },
    { clave: 'demandada', titulo: 'Demandada', color: '#fde3cf',
      re: /^(DEMANDAD[OA]S?|EJECUTAD[OA]S?|REQUERID[OA]S?|DENUNCIAD[OA]S?|INCIDENTAD[OA]S?)\b/ },
    { clave: 'citada', titulo: 'Citada / terceros', color: '#dcf2df',
      re: /^(CIT|CITAD|TERCER|ASEGURADOR)/ },
    { clave: 'mediador', titulo: 'Mediador', color: '#d4f1f4',
      re: /^(MEDIADOR|MEDIADORA|CONCILIADOR)/ },
    { clave: 'auxiliar', titulo: 'Peritos y auxiliares', color: '#ece0f7',
      re: /^(PERITO|SINDIC|CURADOR|TUTOR|ADMINISTRADOR|MARTILLER|DEFENSOR|ASESOR|INTERVENTOR|LIQUIDADOR|ENAJENADOR|TASADOR|CONSULTOR)/ },
    { clave: 'fiscal', titulo: 'Fiscalía', color: '#f8d7d7',
      re: /^(FISCAL|MINISTERIO PUBLICO FISCAL)/ },
    // «LETRADO POR DERECHO PROPIO» es una parte (sin «:»), no el letrado de otra.
    { clave: 'letradoPropio', titulo: 'Letrado por derecho propio', color: '#fff4c2',
      re: /^LETRAD/ }
  ];
  // Peritos: un color fijo por especialidad, igual en todos los expedientes.
  // Las más comunes tienen el suyo; el resto sale de un cálculo sobre el
  // nombre de la especialidad (también fijo).
  const PERITOS_FIJOS = [
    { re: /MEDIC|PSIQUIATR|TRAUMATOLOG|ODONTOLOG/, color: '#ece0f7' },     // violeta
    { re: /MECANIC|AUTOMOTOR|ACCIDENTOLOG/, color: '#d9e4f0' },             // gris azulado
    { re: /CONTAD|CONTABL|ECONOM|ACTUARI/, color: '#f5d9ec' },              // malva
    { re: /PSICOLOG/, color: '#dcdcf7' },                                   // lavanda
    { re: /INFORMATIC|SISTEMAS|COMPUTAC/, color: '#d8ecf7' },              // celeste
    { re: /CALIGRAF|DOCUMENTOLOG/, color: '#e8d5e0' },                      // rosa viejo
    { re: /INGENIER|ARQUITECT|AGRIMENS|CONSTRUC/, color: '#e2ead0' },       // verde grisáceo
    { re: /TASADOR|MARTILLER|INMOBILIAR/, color: '#efe3d0' },               // arena
    { re: /TRADUCTOR|INTERPRETE/, color: '#e6e0f0' }                        // lila gris
  ];
  const COLORES_PERITOS = ['#f0dcf5', '#dde3f5', '#f2e0e8', '#e0ecea', '#ece6d8', '#e4dcef'];

  // Número fijo a partir de un texto (para elegir siempre el mismo color).
  function hashTexto(t) {
    let h = 0;
    for (const ch of normalizar(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h;
  }

  function colorPerito(profesion) {
    const t = normalizar(profesion);
    const fijo = PERITOS_FIJOS.find(f => f.re.test(t));
    return fijo ? fijo.color : COLORES_PERITOS[hashTexto(t) % COLORES_PERITOS.length];
  }

  function tituloPerito(profesion) {
    const t = String(profesion || '').toLowerCase();
    return 'Perito ' + t;
  }

  // Colores para letrados o partes que no encajan en un rol. Salen de un
  // cálculo sobre el nombre: el mismo letrado tiene siempre el mismo color.
  // Distintos de los de los roles y de los peritos.
  const COLORES_OTROS = ['#ebe3d3', '#e4e4e4', '#f2f2d0', '#f6e6c8', '#e8e0d8', '#efe9e1'];

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  }

  // Texto visible de una celda: LEX100 mete scripts de globos de ayuda
  // («//<![CDATA[ new ToolTip(…)») dentro de algunas celdas.
  function texto(el) {
    if (!el) return '';
    const copia = el.cloneNode(true);
    copia.querySelectorAll('script, style').forEach(n => n.remove());
    return copia.textContent.replace(/\s+/g, ' ').trim();
  }

  function rolDeTipo(tipo) {
    const t = normalizar(tipo);
    return ROLES.find(r => r.re.test(t)) || null;
  }

  // ─── Intervinientes (pestaña de LEX100) ──────────────────────────────
  // Filas de la tabla: parte («ACTOR | LOPEZ JORGE IVAN | …») seguida de sus
  // letrados («Letrado APODERADO: MARIA NOELIA PIÑEIRO | … | CUIL: 2731…»).
  function leerIntervinientes(doc) {
    const tabla = doc.querySelector('[id$="intervinienteExpListTableintervinienteNormal"]');
    if (!tabla) return null;
    const partes = [];
    let actual = null;
    // Peritos: «MONDO DEBORA VANESA, MEDICINA LEGAL» y su CUIL en Dom. Elect.
    const peritos = doc.querySelector('table[id*="peritoExpListTable"]');
    for (const tr of (peritos ? peritos.rows : [])) {
      if (tr.querySelector('th')) continue;
      const fila = [...tr.cells].map(texto).filter(Boolean).join(' | ');
      const mNombre = fila.match(/(?:^|\|\s)([A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ' .]+?),\s*([^|]+)/);
      if (!mNombre) continue;
      const mCuil = fila.match(/\b(\d{11})\b/);
      partes.push({
        tipo: 'PERITO', nombre: mNombre[1].trim(), profesion: mNombre[2].trim(),
        letrados: [{ nombre: mNombre[1].trim(), cuil: mCuil ? mCuil[1] : '' }]
      });
    }
    // Fiscalía: «Juzgado | FISCALIA NAC… | DR. RICARDO RUBÉN PEYRANO (INT) | CUIL».
    const fiscalias = doc.querySelector('table[id*="fiscaliaListTable"]');
    for (const tr of (fiscalias ? fiscalias.rows : [])) {
      if (tr.querySelector('th')) continue;
      const celdas = [...tr.cells].map(texto).filter(Boolean);
      if (celdas.length < 3) continue;
      const fiscal = celdas[2].replace(/^(DRA?\.?\s+)/i, '').replace(/\s*\(.*?\)\s*$/, '').trim();
      const mCuil = celdas.join(' ').match(/\b(\d{11})\b/);
      partes.push({ tipo: 'FISCAL', nombre: celdas[1], letrados: [{ nombre: fiscal, cuil: mCuil ? mCuil[1] : '' }] });
    }
    for (const tr of tabla.rows) {
      if (tr.querySelector('th')) continue;
      const celdas = [...tr.cells].map(texto).filter(Boolean);
      if (!celdas.length) continue;
      const mLetrado = celdas[0].match(/^Letrado\s+[^:]*:\s*(.+)$/i);
      if (mLetrado) {
        const fila = celdas.join(' ');
        const mCuil = fila.match(/CUIL:\s*(\d{11})/) || fila.match(/\b(\d{11})\b/);
        if (actual) actual.letrados.push({ nombre: mLetrado[1].trim(), cuil: mCuil ? mCuil[1] : '' });
        continue;
      }
      if (celdas.length < 2) continue;
      actual = { tipo: celdas[0], nombre: celdas[1], letrados: [] };
      partes.push(actual);
    }
    return partes;
  }

  // ─── Quién presentó la actuación ─────────────────────────────────────
  function presentante(descripcion) {
    const d = String(descripcion || '');
    // «Web-NOMBRE(20276096762)» o «Web-NOMBRE-27264358545».
    const web = d.match(/Web-\s*([^()[\]]+?)\s*(?:\(|-)\s*(\d{11})\s*\)?\s*\]/i);
    if (web) return { nombre: web[1].trim(), cuil: web[2] };
    const papel = d.match(/^(.*?)\s*\[\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}\]\s*$/);
    if (papel && papel[1].trim()) return { nombre: papel[1].trim(), cuil: '' };
    return null;
  }

  // Coincidencia de nombres sin importar el orden («JIMENEZ CECILIA INES» = «CECILIA INES JIMENEZ»).
  function mismoNombre(a, b) {
    const pa = normalizar(a).split(' ').filter(p => p.length > 1);
    const pb = new Set(normalizar(b).split(' ').filter(p => p.length > 1));
    if (!pa.length || !pb.size) return false;
    const comunes = pa.filter(p => pb.has(p)).length;
    return comunes === pa.length || comunes === pb.size;
  }

  // Un nombre suelto (escrito en papel) contra las partes: solo si coincide con una sola.
  // Escrito en papel: la parte (o letrado) con más palabras en común con el
  // nombre suelto. Tiene que ser una sola; si empatan o no hay ninguna, nada.
  function parteDeNombreSuelto(nombre, partes) {
    const palabras = normalizar(nombre).split(' ').filter(p => p.length > 3 && !/^\d+$/.test(p));
    if (!palabras.length) return null;
    let mejor = null, maximo = 0, empate = false;
    for (const p of partes) {
      const todas = new Set(normalizar(p.nombre + ' ' + p.letrados.map(l => l.nombre).join(' ')).split(' '));
      const n = palabras.filter(w => todas.has(w)).length;
      if (n > maximo) { mejor = p; maximo = n; empate = false; }
      else if (n === maximo && n > 0 && entradaRol(p) !== entradaRol(mejor)) empate = true;
    }
    return maximo && !empate ? mejor : null;
  }

  function entradaRol(p) {
    const r = rolDeTipo(p.tipo);
    return r ? r.clave : 'tipo:' + normalizar(p.tipo);
  }

  // ─── Clasificador ────────────────────────────────────────────────────
  // Devuelve una función (tipo, descripcion) → { clave, titulo, color } o null.
  // Los colores de «otros» se reparten en orden de aparición y la leyenda
  // lista solo lo que efectivamente se usó.
  function crearClasificador(partes) {
    partes = partes || [];
    const otros = new Map();      // clave → entrada
    const usados = new Map();     // clave → { entrada, cantidad }

    function entradaOtro(clave, titulo, color) {
      if (!otros.has(clave)) {
        otros.set(clave, { clave, titulo, color: color || COLORES_OTROS[hashTexto(clave) % COLORES_OTROS.length] });
      }
      return otros.get(clave);
    }

    const peritos = new Map();    // especialidad → entrada

    // Partes con rol: si hay una sola de ese rol, la entrada es el rol; si hay
    // varias, cada una tiene la suya («demandada:2») con su tono y su nombre.
    const porParte = new Map();   // parte → entrada

    function nombreCorto(nombre) {
      const t = String(nombre || '').trim();
      return t.length > 28 ? t.slice(0, 27) + '…' : t;
    }

    function entradaDeParte(p) {
      if (p.profesion) {
        const clave = 'perito:' + normalizar(p.profesion);
        if (!peritos.has(clave)) peritos.set(clave, { clave, titulo: tituloPerito(p.profesion), color: colorPerito(p.profesion) });
        return peritos.get(clave);
      }
      const rol = rolDeTipo(p.tipo);
      if (!rol) return entradaOtro('tipo:' + normalizar(p.tipo), p.tipo.charAt(0) + p.tipo.slice(1).toLowerCase());
      if (porParte.has(p)) return porParte.get(p);
      const mismas = partes.filter(x => !x.profesion && rolDeTipo(x.tipo) === rol);
      let entrada = rol;
      if (mismas.length > 1) {
        const n = Math.max(0, mismas.indexOf(p));
        const tonos = TONOS[rol.clave] || [rol.color];
        entrada = {
          clave: rol.clave + ':' + (n + 1),
          titulo: rol.titulo + ' ' + (n + 1) + ' — ' + nombreCorto(p.nombre),
          color: tonos[n % tonos.length]
        };
      }
      porParte.set(p, entrada);
      return entrada;
    }

    // Un letrado que representa a varias partes: sus escritos son de todas.
    function entradaConjunta(ps) {
      const entradas = ps.map(entradaDeParte);
      if (new Set(entradas.map(e => e.clave)).size === 1) return entradas[0];
      const rol = rolDeTipo(ps[0].tipo);
      const plural = { actora: 'Actores', demandada: 'Demandados', citada: 'Citadas' };
      const titulo = (rol && ps.every(x => rolDeTipo(x.tipo) === rol) ? (plural[rol.clave] || rol.titulo) : 'Partes') +
        ': ' + ps.map(x => nombreCorto(x.nombre)).join(' y ');
      const clave = 'conjunta:' + entradas.map(e => e.clave).join('+');
      return entradaOtro(clave, titulo, entradas[0].color);
    }

    function anotar(e) {
      if (!e) return null;
      const u = usados.get(e.clave) || { entrada: e, cantidad: 0 };
      u.cantidad++;
      usados.set(e.clave, u);
      return e;
    }

    function clasificar(tipo, descripcion) {
      const pr = presentante(descripcion);
      const esEscrito = /ESCRITO/i.test(tipo || '');
      if (!pr || (!pr.cuil && !esEscrito)) return null;   // juzgado o trámite: sin color

      // 1. Por CUIL del letrado.
      if (pr.cuil) {
        const ps = partes.filter(x => x.letrados.some(l => l.cuil === pr.cuil));
        if (ps.length) return anotar(ps.length > 1 ? entradaConjunta(ps) : entradaDeParte(ps[0]));
      }
      // 2. Por nombre del letrado o de la parte.
      const porNombre = partes.find(x => x.letrados.some(l => mismoNombre(l.nombre, pr.nombre)) || mismoNombre(x.nombre, pr.nombre));
      if (porNombre) return anotar(entradaDeParte(porNombre));
      // 3. Escrito en papel: por las palabras del nombre. Si no coincide con
      //    ninguna parte («CCF_001632», un número de cédula…), queda en blanco.
      if (!pr.cuil) {
        const p = parteDeNombreSuelto(pr.nombre, partes);
        return p ? anotar(entradaDeParte(p)) : null;
      }
      // 4. Letrado de un escrito web que no figura en Intervinientes: color propio.
      return anotar(entradaOtro('nombre:' + normalizar(pr.nombre), pr.nombre));
    }

    // Leyenda: roles primero (en su orden) y después los demás.
    function leyenda() {
      const lista = [...usados.values()];
      const orden = e => {
        const base = e.entrada.clave.replace(/^conjunta:/, '').split(/[:+]/)[0];
        const i = ROLES.findIndex(r => r.clave === base);
        if (i >= 0) return i + (/^conjunta:/.test(e.entrada.clave) ? 0.5 : 0);
        return e.entrada.clave.startsWith('perito:') ? ROLES.length : ROLES.length + 1;
      };
      lista.sort((a, b) => orden(a) - orden(b) || a.entrada.clave.localeCompare(b.entrada.clave, 'es', { numeric: true }));
      // Detalle (para el globo de ayuda): qué partes y letrados entran en cada color.
      const detalle = clave => partes
        .filter(p => entradaDeParte(p).clave === clave)
        .map(p => p.tipo + ': ' + p.nombre + (p.letrados.length ? ' (' + p.letrados.map(l => l.nombre).join(', ') + ')' : ''))
        .join(' · ');
      return lista.map(u => ({
        clave: u.entrada.clave, titulo: u.entrada.titulo, color: u.entrada.color, cantidad: u.cantidad,
        detalle: detalle(u.entrada.clave) || u.entrada.titulo
      }));
    }

    // entradaDeParte: color de una parte por su tipo (para pintar la pestaña Intervinientes).
    return { clasificar, leyenda, entradaDeParte };
  }

  globalThis.InfocivilPartes = { leerIntervinientes, presentante, crearClasificador, textoVisible: texto, ROLES };
})();
