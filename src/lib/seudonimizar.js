// seudonimizar.js — Reemplaza los datos personales del expediente por
// seudónimos, para la exportación a Markdown «seudonimizada».
//
// Se hace en dos pasos sobre TODO el expediente (registrar → texto), para
// que una persona tenga el mismo seudónimo en todas las actuaciones:
//
//   1. Personas conocidas: los intervinientes de LEX100 (partes y letrados,
//      con su CUIL). Cada uno se busca con sus variantes («PEREZ,
//      Juan Carlos», «Juan Carlos Pérez», «Pérez», «Pérez, Juan»), sin
//      distinguir acentos ni mayúsculas, y se reemplaza por su rol:
//      «ACTOR», «DEMANDADO 2», «LETRADO/A DE ACTOR».
//   2. Terceros (testigos, familiares, menores, conductores…): se buscan con
//      las reglas de daor que tienen un indicio claro de que es una persona
//      — un tratamiento o un rol antes («Sr.», «la testigo», «hija de»), el
//      formato «APELLIDO, Nombre», o un verbo declarativo después («Juan
//      Díaz manifestó») — y después se reemplazan TODAS sus apariciones,
//      también el apellido suelto. NO se usa la regla de daor de «dos
//      palabras con mayúscula»: en un expediente entero toma lugares,
//      formularios y títulos («Partido de Zárate») como si fueran personas.
//   3. Datos con formato: DNI, CUIL de personas, domicilios (daor), correo,
//      teléfono y CBU.
// Se respetan las zonas protegidas de daor (fechas, citas, leyes).
//
// Las personas jurídicas (S.A., aseguradoras, bancos…) no se tocan, ni los
// magistrados, funcionarios y peritos (los de LEX100 y los que el texto
// presenta como perito). Todos los reemplazos quedan en una tabla de
// correspondencias, que se descarga aparte.

import * as daor from './daor-motor.js';

const PARTICULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'E', 'DA', 'DI', 'VON', 'VAN']);
const JURIDICA = /\b(S\.?\s?A\.?|S\.?\s?R\.?\s?L\.?|S\.?\s?A\.?\s?S\.?|S\.?\s?C\.?|SOCIEDAD|COMPA[ÑN]IA|CIA\.?|BANCO|SEGUROS?|ASEGURADORA|COOPERATIVA|ASOCIACI[ÓO]N|FUNDACI[ÓO]N|MUTUAL|CONSORCIO|GOBIERNO|ESTADO|MINISTERIO|MUNICIPALIDAD|EMPRESA|CLUB|SINDICATO|OBRA SOCIAL|UNIVERSIDAD|INSTITUTO|ART)\b/i;
const MIN_APELLIDO_SOLO = 4;
// Palabras de trámite que aparecen en mayúsculas en descripciones y títulos
// («CONTESTACION DE DEMANDA», «ACREDITA DILIGENCIAMIENTO»): no son nombres.
const TRAMITE = new Set(('CONTESTACION CONTESTA DEMANDA DEMANDADO DEMANDADA ESCRITO ESCRITOS PROVEIDO PROVEE TRASLADO NOTIFICACION NOTIFICA CEDULA ' +
  'OFICIO OFICIOS MANDAMIENTO ACREDITA DILIGENCIAMIENTO PUNTOS PERICIA PERICIAL PERITO PRESENTA PRESENTACION AGREGA SOLICITA PIDE ' +
  'RECURSO APELACION APELA EXPRESA AGRAVIOS CONTESTA FUNDA REPLICA DUPLICA INCIDENTE MEDIDA CAUTELAR EMBARGO INHIBICION ' +
  'HONORARIOS REGULACION LIQUIDACION IMPUGNA IMPUGNACION ACOMPAÑA ACOMPANA DOCUMENTAL PRUEBA PRUEBAS TESTIMONIAL CONFESIONAL ' +
  'INFORMATIVA AUDIENCIA DESPACHO RESOLUCION SENTENCIA INTERLOCUTORIA DEFINITIVA AUTOS ELEVACION CAMARA REMITE RECIBIDO ' +
  'NUEVA CITACION CITA MANIFIESTA DENUNCIA CONSTITUYE DOMICILIO ELECTRONICO PARTE ACTORA FIRMA DIGITAL NOTA INFORME ' +
  'DAÑOS DANOS PERJUICIOS COBRO PESOS DIVORCIO ALIMENTOS SUCESION SUCESORIO DESALOJO EJECUTIVO EJECUCION ORDINARIO SUMARISIMO ' +
  'MEDIACION MEDIADOR ACTA PODER CARTA DOCUMENTO TITULO PLANILLA CERTIFICADO PROYECTO ORDEN CUMPLASE HAGASE SABER VISTA CORRASE ' +
  'PRONTO URGENTE SUSPENSION RIESGO FECHA ENTRADA WEB JUZGADO SECRETARIA SALA ' +
  'SERA JUSTICIA PROVEER CONFORMIDAD DIGO OTROSI PETITORIO OBJETO HECHOS DERECHO ANTECEDENTES FUNDAMENTOS RESUELVO CONSIDERANDO ' +
  'VISTOS RESULTANDO SE PRESENTA PERSONERIA RESERVA CASO FEDERAL OFRECE CONTESTA EXPRESA BUENOS AIRES CIUDAD AUTONOMA ' +
  'TITULAR DESCENTRALIZADA UNIDAD FUNCIONAL DEPARTAMENTO DEPARTAMENTAL PARTIDO DISTRITO SECCIONAL COMISARIA HOSPITAL CLINICA SANATORIO ' +
  'CALLE AVENIDA RUTA BARRIO LOCALIDAD MUNICIPIO PROVINCIA REGISTRO OFICINA CENTRO DIRECCION POLICIA FISCALIA DEFENSORIA ASESORIA ' +
  'JUEZ JUEZA DEFENSORA DEFENSOR OFICIAL ASESOR ASESORA TUTOR CURADOR NACIONAL GENERAL ESPECIAL ' +
  // Los propios seudónimos (por si el texto ya pasó por acá).
  'ACTOR PERSONA NNYA LETRADO LETRADA EXPEDIENTE CITADO GARANTIA ' +
  'FISCAL AGENTE JERARQUIA CIENTIFICA EDITORIAL FUNCIONARIO FUNCIONARIA DENUNCIANTE APELLIDO NOMBRE NOMBRES MEDIADORA PENAL ' +
  'COMISARIO COMISARIA OFICIAL SARGENTO CABO SUBOFICIAL INSPECTOR AYUDANTE INSTRUCCION SUMARIO ESCRIBANO ESCRIBANA NOTARIO TRADUCTOR ' +
  // Rubros indemnizatorios y figuras penales («DAÑO MORAL», «Lesiones culposas»).
  'DANO MORAL PSIQUICO FISICO ESTETICO PATRIMONIAL INCAPACIDAD SOBREVINIENTE LUCRO CESANTE PERDIDA CHANCE GASTOS MEDICOS FARMACIA ' +
  'TRATAMIENTO PSICOLOGICO PSICOLOGICA TERAPIA KINESIOLOGIA REPARACION PRIVACION USO DESVALORIZACION VEHICULO INTERESES ' +
  'LESIONES CULPOSAS CULPOSO GRAVES LEVES HOMICIDIO DELITO ACCIDENTE TRANSITO SINIESTRO COLISION').split(/\s+/));

// Texto sin acentos y en mayúsculas, con el MISMO largo que el original
// (un carácter por carácter): las posiciones sirven para los dos.
function normalizar(t) {
  let s = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    const u = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    s += u.length === 1 ? u : ch;
  }
  return s;
}
function escaparRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function sinAcentosMay(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim(); }
// Palabras de un nombre. Se descartan las aclaraciones procesales entre paréntesis
// («(DESISTIDA)», «(SUCESORES)») y las piezas sin letras («(.», «-»): no son parte del
// nombre, y una pieza como «(.» rompía la regex de las iniciales (grupo sin cerrar).
function palabras(s) {
  return sinAcentosMay(s).replace(/\([^()]*\)/g, ' ').split(/[\s,]+/).filter(w => /[A-Z]/.test(w));
}

// Regex sobre el texto normalizado: las palabras en orden, separadas por
// espacios, comas o puntos de abreviatura, y sin letras pegadas.
function patronDe(pals) {
  return new RegExp('(?<![A-Z0-9])' + pals.map(escaparRe).join('[\\s,.]+') + '(?![A-Z0-9])', 'g');
}
// Apellido seguido de uno o más nombres (o al revés), de los que tiene la persona.
function patronApellidoNombres(ap, nom, alReves) {
  if (!nom.length) return patronDe(ap);   // sólo quedaba una aclaración entre paréntesis
  // Cada nombre de pila, completo o como inicial con punto («Martín E. Sosa»).
  // La inicial sólo de palabras que empiezan con letra, y escapada.
  const iniciales = [...new Set(nom.filter(w => /^[A-Z]/.test(w)).map(w => w[0]))];
  const alt = '(?:' + nom.map(escaparRe).concat(iniciales.map(i => escaparRe(i) + '\\.')).join('|') + ')';
  const nombres = alt + '(?:[\\s.,]*' + alt + ')*';
  const apell = ap.map(escaparRe).join('[\\s]+');
  const cuerpo = alReves ? nombres + '[\\s]+' + apell : apell + '[\\s,]+' + nombres;
  return new RegExp('(?<![A-Z0-9])' + cuerpo + '(?![A-Z0-9])', 'g');
}

function rolLegible(tipo) {
  return sinAcentosMay(tipo).replace(/\bPARTE\b\s*/, '') || 'PARTE';
}

// Palabra de un nombre: con mayúscula inicial, o toda en mayúsculas («Martín SOSA»).
const PALABRA_NOMBRE = "[A-ZÁÉÍÓÚÑ][a-záéíóúñA-ZÁÉÍÓÚÑ\\-']+";
// Indicios de daor, más otros frecuentes en un expediente completo.
const TRIGGERS_EXTRA = ['[Hh]ij[oa]s?\\s+menor(?:es)?(?:\\s+de\\s+edad)?', '[Mm]enor(?:es)?(?:\\s+de\\s+edad)?', '[Nn]i[ñn][oa]', '[Aa]dolescente',
  '[Tt]estigo', '[Ii]mputad[oa]', '[Vv]íctima', '[Vv]ictima', '[Cc]onductor(?:a)?', '[Pp]rogenitor(?:a)?', '[Aa]compañante', '[Tt]itular'];
const RE_TRIGGER = new RegExp('\\b(?:' + TRIGGERS_EXTRA.concat(daor.NAME_TRIGGERS).join('|') + ')[\\s,:]+(' + PALABRA_NOMBRE + '(?:\\s+(?:de|del|la|los|las|y)\\s+|\\s+)?(?:' + PALABRA_NOMBRE + '\\s*){0,4})', 'g');
const RE_APELLIDO_COMA = /\b([A-ZÁÉÍÓÚÑ]{2,}(?:[\-\s][A-ZÁÉÍÓÚÑ]{2,})*),\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+){0,3})/g;
const RE_VERBO = new RegExp('\\b(' + PALABRA_NOMBRE + '(?:\\s+(?:de|del|la|los|las|y)\\s+|\\s+)(?:' + PALABRA_NOMBRE + '\\s*){0,3})\\s+(?:' + daor.VERB_TRIGGERS.join('|') + ')\\b', 'g');
const CARGO_ANTES = /\b(juez|jueza|jueces|magistrad[oa]|camarista|vocal|fiscal|defensor[ae]?|secretari[oa]|prosecretari[oa]|ujier|oficial\s+de\s+justicia|ministr[oa])\b[\s:,]*$/i;
// Perito antes del nombre, con su profesión y título si los tiene
// («la perito médica legista Dra. Ana Díaz», «el perito contador Juan Paz»).
// Solo profesiones conocidas: con cualquier palabra, «el perito dijo que Juan
// Pérez…» dejaría a la vista a un tercero.
const PROFESION_PERITO = '(?:m[eé]dic[oa]|legista|contador[a]?|p[uú]blic[oa]|psic[oó]log[oa]|psiquiatra|psicopedagog[oa]|' +
  'ingenier[oa]|mec[aá]nic[oa]|cal[ií]graf[oa]|tasador[a]?|arquitect[oa]|traductor[a]?|int[eé]rprete|odont[oó]log[oa]|' +
  'kinesi[oó]log[oa]|inform[aá]tic[oa]|agrimensor[a]?|bioqu[ií]mic[oa]|martiller[oa]|liquidador[a]?|accident[oó]log[oa]|' +
  'oficial|designad[oa]|interviniente|de\\s+parte|asistente\\s+social|trabajador[a]?\\s+social)';
const CARGO_PERITO = new RegExp('\\bperit[oa]s?(?:\\s+' + PROFESION_PERITO + '){0,3}(?:\\s+(?:Dr|Dra|Lic|Ing|Arq|Cdor|Cdora)\\.?)?[\\s:,]*$', 'i');
const CARGO_DESPUES = /^[\s,]*(juez|jueza|secretari[oa]|prosecretari[oa]|fiscal|defensor[ae]?|vocal|camarista|presidente)/i;
// «su hija menor Lucía», «el niño Tomás». No basta «hija de», que precede al padre o la madre.
const TRATAMIENTO_ANTES = /\b(?:sr|sra|srta|dr|dra|se[ñn]ora?|coactora?)\.?\s*$/i;
const MENOR_ANTES = /\b(menor(es)?(\s+de\s+edad)?|ni[ñn][oa]s?|adolescentes?|nnya)\b[^.;]{0,20}$/i;

export function crearSeudonimizador(exp) {
  const personas = [];     // { etiqueta, real, patrones: [{ re, cuil }] }
  const juridicas = [];    // nombres de personas jurídicas intervinientes (no se tocan)
  const tabla = new Map(); // etiqueta → { real, tipo }
  const terceros = new Map(); // apellido normalizado → persona
  let nTercero = 0, nMenor = 0;
  let todos = null;        // patrones ordenados (se arma al empezar a reemplazar)

  function nuevaPersona(etiqueta, real, tipo) {
    const p = { etiqueta, real, patrones: [], tercero: /detectado/.test(tipo) };
    personas.push(p);
    tabla.set(etiqueta, { real, tipo });
    todos = null;
    return p;
  }
  // Variantes de un nombre: apellido + nombres en los dos órdenes, con
  // nombres parciales o iniciales, y el apellido solo.
  function variantes(p, ap, nom, conApellidoSolo) {
    const sig = ap.filter(w => !PARTICULAS.has(w));
    if (ap.length && nom.length) {
      p.patrones.push({ re: patronApellidoNombres(ap, nom, false) });
      p.patrones.push({ re: patronApellidoNombres(ap, nom, true) });
      // Apellido compuesto: en el texto suele ir uno solo («Ana García»).
      if (sig.length > 1) sig.filter(w => w.length >= 3).forEach(w => {
        p.patrones.push({ re: patronApellidoNombres([w], nom, false) });
        p.patrones.push({ re: patronApellidoNombres([w], nom, true) });
      });
    }
    if (conApellidoSolo && sig.join('').length >= MIN_APELLIDO_SOLO) p.patrones.push({ re: patronDe(ap), solo: sig });
    if (conApellidoSolo && sig.length > 1) sig.filter(w => w.length >= MIN_APELLIDO_SOLO).forEach(w => p.patrones.push({ re: patronDe([w]), solo: [w] }));
    p.apellidos = (p.apellidos || []).concat(sig);
    p.nombres = (p.nombres || []).concat(nom);
  }
  // LEX100 da las partes y los peritos como «APELLIDO NOMBRES» sin coma
  // («GARCIA JUAN PABLO») y los letrados como «NOMBRES APELLIDO» («LAURA
  // BEATRIZ SOSA»). Sin coma no se sabe si el apellido es una palabra o
  // dos: se prueban las dos («GARCIA» o «GARCIA JUAN»), y el apellido solo
  // únicamente con una palabra.
  function patronesNombre(p, nombre, conApellidoSolo, apellidoPrimero) {
    const N = sinAcentosMay(nombre);
    if (N.includes(',')) {
      const [a, n] = N.split(',');
      variantes(p, palabras(a), palabras(n || ''), conApellidoSolo);
      return;
    }
    const pal = palabras(N);
    if (!pal.length) return;
    p.patrones.push({ re: patronDe(pal) });
    if (pal.length < 2) return;
    const corte = (k) => apellidoPrimero ? [pal.slice(0, k), pal.slice(k)] : [pal.slice(pal.length - k), pal.slice(0, pal.length - k)];
    const [ap1, nom1] = corte(1);
    variantes(p, ap1, nom1, conApellidoSolo);
    if (pal.length >= 3) {
      const [ap2, nom2] = corte(2);
      // Con dos palabras de apellido, solo el nombre completo (sin el apellido solo).
      const q = { patrones: [] };
      variantes(q, ap2, nom2, false);
      p.patrones.push(...q.patrones);
    }
  }

  function patronesCuil(p, cuil) {
    const d = String(cuil || '').replace(/\D/g, '');
    if (d.length !== 11) return;
    // CUIL con o sin guiones, y el DNI que lleva adentro (con o sin puntos y sin el 0 de adelante).
    const dni = d[2] === '0' ? '0?' + d[3] + '[.]?' + d.slice(4, 7) + '[.]?' + d.slice(7, 10) : d.slice(2, 4) + '[.]?' + d.slice(4, 7) + '[.]?' + d.slice(7, 10);
    p.patrones.push({ cuil: true, re: new RegExp('(?<![0-9])' + d.slice(0, 2) + '[-\\s.]*' + dni + '[-\\s.]*' + d.slice(10) + '(?![0-9])', 'g') });
    p.patrones.push({ cuil: true, re: new RegExp('(?<![0-9])' + dni + '(?![0-9])', 'g') });
  }

  // 1. Intervinientes de LEX100 → etiquetas por rol, numeradas si se repiten
  // (solo entre personas: las jurídicas mantienen su nombre).
  // Fiscalía y peritos quedan con su nombre, como los magistrados y funcionarios.
  const esPerito = (p) => /^PERIT/.test(rolLegible(p.tipo));
  const todosInter = (exp && exp.intervinientes) || [];
  const partes = todosInter.filter(p => rolLegible(p.tipo) !== 'FISCAL' && !esPerito(p));
  // Palabras de los nombres de los peritos: un «tercero» formado solo por
  // ellas («Lorena Ferrari», «Ferrari, Lorena») es el perito y no se tapa.
  const palabrasPeritos = new Set();
  todosInter.filter(esPerito).forEach(p => palabras(sinAcentosMay(p.nombre || '').replace(/,/g, ' '))
    .forEach(w => { if (w.length >= 3 && !PARTICULAS.has(w)) palabrasPeritos.add(w); }));
  const esJuridica = (n) => JURIDICA.test(String(n || ''));
  const porRol = new Map(), cuentaRol = new Map();
  partes.forEach(p => { if (!esJuridica(p.nombre)) { const r = rolLegible(p.tipo); porRol.set(r, (porRol.get(r) || 0) + 1); } });
  partes.forEach(p => {
    const rol = rolLegible(p.tipo);
    let etiqueta = rol;
    let per0 = null;
    if (esJuridica(p.nombre)) {
      juridicas.push(sinAcentosMay(p.nombre));
      etiqueta = sinAcentosMay(p.nombre);
    } else {
      if (porRol.get(rol) > 1) { const n = (cuentaRol.get(rol) || 0) + 1; cuentaRol.set(rol, n); etiqueta = rol + ' ' + n; }
      const real = String(p.nombre || '').replace(/\s+/g, ' ').trim();
      if (real.length >= 3) {
        const per = nuevaPersona(etiqueta, real + (p.cuil ? ' (CUIL ' + p.cuil + ')' : ''), 'interviniente');
        patronesNombre(per, real, true, true);   // partes: «APELLIDO NOMBRES»
        patronesCuil(per, p.cuil);
        per0 = per;
      }
    }
    const letrados = (p.letrados || []).filter(l => l && l.nombre && sinAcentosMay(l.nombre) !== sinAcentosMay(p.nombre));
    (p.letrados || []).forEach(l => { if (per0 && l && l.cuil && sinAcentosMay(l.nombre) === sinAcentosMay(p.nombre)) patronesCuil(per0, l.cuil); });
    letrados.forEach((l, i) => {
      const et = 'LETRADO/A' + (letrados.length > 1 ? ' ' + (i + 1) : '') + ' DE ' + etiqueta;
      const per = nuevaPersona(et, l.nombre + (l.cuil ? ' (CUIL ' + l.cuil + ')' : ''), 'interviniente');
      patronesNombre(per, l.nombre, true, false); // letrados: «NOMBRES APELLIDO»
      patronesCuil(per, l.cuil);
    });
  });
  // El número del expediente («99380/2012», con o sin «CIV»).
  const mNum = String((exp && exp.numero) || '').match(/(\d{1,7})\s*\/\s*(\d{4})/);
  if (mNum) {
    const p = nuevaPersona('[EXPEDIENTE]', exp.numero, 'número de expediente');
    p.patrones.push({ re: new RegExp('(?<![0-9/])(?:[A-Z]{2,4}\\s+)?' + mNum[1] + '\\s*/\\s*' + mNum[2] + '(?:/[A-Z0-9]+)*(?![0-9])', 'g') });
  }

  function patronesOrdenados() {
    if (!todos) {
      todos = [];
      // Un apellido que comparten dos personas (madre e hijo, hermanos) no se
      // reemplaza solo: no se sabría de quién es. Se reemplaza con el nombre.
      const cuenta = new Map();
      personas.forEach(p => new Set(p.patrones.filter(x => x.solo).map(x => x.solo.join(' '))).forEach(k => cuenta.set(k, (cuenta.get(k) || 0) + 1)));
      personas.forEach(p => p.patrones.forEach(x => {
        if (x.solo && p.tercero && cuenta.get(x.solo.join(' ')) > 1) return;
        // Variante sin el límite izquierdo, para el nombre pegado a la palabra
        // anterior por la extracción del PDF («el coactorGarcía»): se acepta
        // solo en el cambio de minúscula a mayúscula (ver buscarConocidas).
        const IZQ = '(?<![A-Z0-9])';
        const pegado = x.cuil || !x.re.source.startsWith(IZQ) ? null : new RegExp(x.re.source.slice(IZQ.length), 'g');
        todos.push({ re: x.re, pegado, cuil: !!x.cuil, solo: !!x.solo, p, largo: x.re.source.length });
      }));
      // Primero los nombres completos y después los apellidos sueltos (así
      // «Tobías García», el hijo, no queda como «Bautista» + el apellido de
      // la madre); en cada grupo, los intervinientes antes que los terceros, y
      // los más largos primero.
      todos.sort((a, b) => (a.solo - b.solo) || (a.p.tercero - b.p.tercero) || (b.largo - a.largo));
    }
    return todos;
  }

  function solapa(a, lista) { return lista.some(e => a.start < e.end && a.end > e.start); }

  // Personas conocidas (intervinientes y terceros ya registrados) en un texto.
  function buscarConocidas(t, norm) {
    // Se juntan todas las coincidencias y se eligen sin superponerse: primero
    // los nombres (antes que los apellidos sueltos), los intervinientes antes
    // que los terceros y, a igualdad, la coincidencia más larga
    // («GOMEZ ALVAREZ, MARIA» entera y no «GOMEZ ALVAREZ» + «, MARIA»).
    const cand = [];
    const MIN = /[a-záéíóúñü]/, MAY = /[A-ZÁÉÍÓÚÑ]/;
    for (const { re, pegado, cuil, solo, p } of patronesOrdenados()) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(norm)) !== null) {
        // El apellido suelto, solo si en el texto está con mayúscula
        // («García»), no como palabra común («jerarquía constitucional»).
        // Salvo después de un tratamiento («la Sra. garcía», mal escrito en minúscula).
        if (solo && !MAY.test(t[m.index]) && !TRATAMIENTO_ANTES.test(t.slice(Math.max(0, m.index - 12), m.index))) continue;
        cand.push({ start: m.index, end: m.index + m[0].length, solo, tercero: p.tercero, p: cuil ? null : p, rep: cuil ? '[CUIL/DNI de ' + p.etiqueta + ']' : p.etiqueta });
      }
      // Pegado a la palabra anterior: «coactorGarcía» (minúscula y después mayúscula).
      if (!pegado) continue;
      pegado.lastIndex = 0;
      while ((m = pegado.exec(norm)) !== null) {
        const i = m.index;
        if (i > 0 && MIN.test(t[i - 1]) && MAY.test(t[i]))
          cand.push({ start: i, end: i + m[0].length, solo, tercero: p.tercero, p, rep: ' ' + p.etiqueta });
      }
    }
    // Nombres de pila de la persona inmediatamente antes, aunque estén pegados
    // («Ricardo JavierGarcía», «elcoactorRicardo Javier García»): si el
    // apellido ya se tapó, los nombres sueltos no pueden quedar a la vista.
    // Se agrega como candidato más largo, sin quitar el original.
    cand.slice().forEach(e0 => {
      const noms = ((e0.p && e0.p.nombres) || []).filter(n => n.length >= 3);
      if (!noms.length) return;
      const e = Object.assign({}, e0);
      for (;;) {
        let s = e.start;
        while (s > 0 && /[\s,]/.test(norm[s - 1])) s--;
        const n = noms.find(n => norm.slice(s - n.length, s) === n);
        if (!n) break;
        const i = s - n.length, antes = i > 0 ? t[i - 1] : '';
        // Palabra entera, o pegada a una palabra anterior en minúscula («elcoactorRicardo»).
        if (!(antes === '' || !/[A-Z0-9]/.test(norm[i - 1]) || (MIN.test(antes) && MAY.test(t[i])))) break;
        if (!MAY.test(t[i])) break;
        e.start = i;
        e.rep = (MIN.test(antes) ? ' ' : '') + e.rep.trimStart();
      }
      if (e.start < e0.start) cand.push(e);
    });
    cand.sort((a, b) => (a.solo - b.solo) || (a.tercero - b.tercero) || ((b.end - b.start) - (a.end - a.start)) || (a.start - b.start));
    const ents = [];
    for (const e of cand) if (!solapa(e, ents)) ents.push(e);
    return ents;
  }


  function esCandidato(t, nombre, start, conocidas, protegidas) {
    const e = { start, end: start + nombre.length };
    if (solapa(e, conocidas) || daor.isInProtectedRange(e.start, e.end, protegidas)) return false;
    const words = nombre.split(/[\s,]+/).filter(Boolean);
    if (words.some(w => daor.STOP_WORDS.has(w))) return false;
    const N = sinAcentosMay(nombre);
    if (N.split(/[\s,-]+/).some(w => TRAMITE.has(w))) return false;
    if (juridicas.some(j => j.includes(N))) return false;
    const antes = daor.contextBefore(t, start, 60);
    if (CARGO_ANTES.test(antes) || CARGO_PERITO.test(antes)) return false;
    const pal = palabras(N.replace(/,/g, ' ')).filter(w => !PARTICULAS.has(w));
    if (palabrasPeritos.size && pal.length && pal.every(w => palabrasPeritos.has(w))) return false;
    if (CARGO_DESPUES.test(t.slice(e.end, e.end + 40))) return false;
    return true;
  }

  // Paso 1: recorre un texto y anota los terceros que encuentra (todavía no reemplaza).
  function registrar(t) {
    if (!t) return;
    const norm = normalizar(t);
    // Solo los nombres completos ya conocidos tapan un candidato: un apellido
    // suelto conocido no («Tobías García» puede ser el hijo de «García»).
    const conocidas = buscarConocidas(t, norm).filter(e => !e.solo);
    const protegidas = daor.detectDates(t).concat(daor.detectConfCitationRanges(t), daor.detectLegalReferenceRanges(t));
    const anotar = (nombre, start, apellidoPrimero) => {
      nombre = nombre.trim().replace(/[,.;:]$/, '').replace(/\s+(de|del|la|los|las|y)$/i, '').trim();
      if (nombre.length < 4 || nombre.split(/[\s,]+/).length < 2) return;
      if (!esCandidato(t, nombre, start, conocidas, protegidas)) return;
      const N = sinAcentosMay(nombre);
      let ap, nom;
      if (N.includes(',')) { [ap, nom] = N.split(',').map(palabras); }
      else {
        const pal = palabras(N).filter(w => !PARTICULAS.has(w));
        if (apellidoPrimero) { ap = [pal[0]]; nom = pal.slice(1); } else { ap = [pal[pal.length - 1]]; nom = pal.slice(0, -1); }
      }
      const clave = ap.join(' ');
      if (!clave || clave.length < 3) return;
      if (terceros.has(clave + '|' + (nom || []).join(' '))) return;
      // Mismo apellido que un interviniente y un nombre en común (o sin
      // nombre): es el interviniente escrito de otra forma («Benedetti Hugo
      // Alfredo» por «BENEDETTI, HUGO ALBERTO»), no un tercero.
      const inter = personas.find(p => !p.tercero && p.apellidos && ap.some(w => p.apellidos.includes(w)) &&
        (!nom || !nom.length || nom.some(w => (p.nombres || []).includes(w))));
      if (inter) return;
      // Mismo apellido y nombre que un tercero ya anotado: es el mismo.
      const igual = personas.find(p => p.tercero && p.apellidos && ap.every(w => p.apellidos.includes(w)) &&
        (!nom || !nom.length || nom.some(w => (p.nombres || []).includes(w))));
      if (igual) return;
      const menor = MENOR_ANTES.test(daor.contextBefore(t, start, 60));
      const et = menor ? 'NNyA ' + (++nMenor) : 'PERSONA ' + (++nTercero);
      const per = nuevaPersona(et, nombre, menor ? 'menor (detectado)' : 'tercero (detectado)');
      terceros.set(clave + '|' + (nom || []).join(' '), per);
      per.apellidos = ap; per.nombres = nom || [];
      if (nom && nom.length) {
        per.patrones.push({ re: patronApellidoNombres(ap, nom, false) });
        per.patrones.push({ re: patronApellidoNombres(ap, nom, true) });
      }
      // El apellido solo, si no es una palabra corta o común.
      if (clave.length >= 5 && !ap.some(w => daor.STOP_WORDS.has(w.charAt(0) + w.slice(1).toLowerCase()) || TRAMITE.has(w))) per.patrones.push({ re: patronDe(ap), solo: ap });
    };
    let m;
    RE_TRIGGER.lastIndex = 0;
    while ((m = RE_TRIGGER.exec(t)) !== null) { const i = t.indexOf(m[1], m.index); if (i >= 0) anotar(m[1], i, false); }
    RE_APELLIDO_COMA.lastIndex = 0;
    while ((m = RE_APELLIDO_COMA.exec(t)) !== null) {
      if (['CABA', 'UBA', 'VISTO', 'VISTOS', 'CONSIDERANDO', 'RESUELVO', 'OTROSI', 'OTROSÍ'].includes(m[1])) continue;
      anotar(m[0], m.index, true);
    }
    RE_VERBO.lastIndex = 0;
    while ((m = RE_VERBO.exec(t)) !== null) { const i = t.indexOf(m[1], m.index); if (i >= 0) anotar(m[1], i, false); }
  }

  // Paso 2: reemplaza en un texto todo lo registrado y los datos con formato.
  function texto(t) {
    if (!t) return t;
    const norm = normalizar(t);
    const protegidas = daor.detectDates(t).concat(daor.detectConfCitationRanges(t), daor.detectLegalReferenceRanges(t));
    // Un apellido suelto que es también un mes («Marzo», «Mayo») no se tapa
    // dentro de una fecha («7 de marzo de 2023»).
    const fechas = daor.detectDates(t);
    const ents = buscarConocidas(t, norm).filter(e => !(e.solo && daor.isInProtectedRange(e.start, e.end, fechas)));
    const libre = (e) => !solapa(e, ents) && !daor.isInProtectedRange(e.start, e.end, protegidas);
    // DNI de daor, salvo montos («$ 1.234.567», «pesos 1.234.567,50»).
    const esMonto = (d) => /(\$|pesos|ars|u\$s|usd)\s*$/i.test(t.slice(Math.max(0, d.start - 8), d.start)) || /^,\d/.test(t.slice(d.end, d.end + 2));
    daor.detectDNI(t).forEach(d => { if (esMonto(d)) return; const e = { start: d.start, end: d.end, rep: '[DNI/CUIT]' }; if (libre(e)) ents.push(e); });
    daor.detectDomicilios(t).forEach(d => { const e = { start: d.start, end: d.end, rep: '[DOMICILIO]' }; if (libre(e)) ents.push(e); });
    const extras = [
      [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[CORREO]'],
      [/(?<![0-9])\d{22}(?![0-9])/g, '[CBU]'],
      // CUIL de personas (20, 23, 24, 27), con guiones, puntos o espacios; los CUIT de empresas (30, 33, 34) quedan.
      [/(?<![0-9$.,])(?:20|23|24|27)[-\s.]*\d{1,2}[.\s]?\d{3}[.\s]?\d{3}[-\s.]*\d(?![0-9])/g, '[CUIL]'],
      // DNI sueltos con puntos (no montos: sin «$» antes ni centavos después).
      [/(?<![0-9$.,]\s?)(?<!\$\s?)\b\d{1,2}\.\d{3}\.\d{3}\b(?!,\d)/g, '[DNI]'],
      // Teléfonos: «(011) 4567-8901», «11 4567-8901», «+54 9 11 4567 8901», «15-4567-8901».
      [/(?<![\w/.,$])(?:\+?54[\s-]?9?[\s-]?)?(?:\(?0?\d{2,4}\)?[\s-]?)?(?:15[\s-]?)?\d{3,4}[\s-]\d{4}(?![\w/.,])/g, '[TELÉFONO]'],
      [/\b(?:tel[ée]fonos?|tel\.|cel(?:ular)?\.?|whatsapp|wsp)\s*(?:n[°º.]?\s*)?:?\s*\+?[\d()\s-]{8,}\d/gi, '[TELÉFONO]'],
      // Dominios de autos: el formato nuevo (AB123CD) siempre; el viejo (ABC123) solo cerca de «dominio», «patente», etc.
      [/\b[A-Z]{2}\s?\d{3}\s?[A-Z]{2}\b/g, '[DOMINIO]'],
      [/\b(?:[Dd]ominio|DOMINIO|[Pp]atente|PATENTE|[Rr]odado|[Vv]eh[íi]culo|[Aa]utomotor)[^.\n]{0,30}?\b[A-Z]{3}\s?\d{3}\b/g, (m) => m.replace(/\b[A-Z]{3}\s?\d{3}\b/, '[DOMINIO]')],
      // Matrícula del abogado: «T° 76 F° 183», «Tomo 76 Folio 183».
      [/\b(?:T[°º.]?|Tomo)\s*[°º]?\s*\d{1,4}\s*,?\s*(?:F[°º.]?|Folio)\s*[°º]?\s*\d{1,4}/g, '[MATRÍCULA]'],
      // Domicilio después de «domicilio (legal|real|constituido…) en», aunque
      // la extracción del PDF haya pegado las palabras («lacalleHipólitoIrigoyen1353»).
      [/(\bdomicilio\s*(?:legal|real|procesal|especial)?\s*(?:constituido)?\s*en\s*(?:la\s*)?)([^,;\n]{3,80}?\d{1,5}[^,;\n]{0,40})/gi, null],
    ];
    extras.forEach(([re, rep]) => { if (rep !== null) return; let m; re.lastIndex = 0; while ((m = re.exec(t)) !== null) {
      const e = { start: m.index + m[1].length, end: m.index + m[0].length, rep: '[DOMICILIO]' };
      // Sacar lo ya tapado que quedó adentro (no se superpone).
      ents.splice(0, ents.length, ...ents.filter(x => !(x.start >= e.start && x.end <= e.end && /^\[/.test(x.rep))));
      if (!solapa(e, ents)) ents.push(e);
    } });
    extras.forEach(([re, rep]) => { if (rep === null) return; let m; re.lastIndex = 0; while ((m = re.exec(t)) !== null) {
      const e = { start: m.index, end: m.index + m[0].length, rep: typeof rep === 'function' ? rep(m[0]) : rep };
      if ((rep === '[DNI]' || rep === '[CUIL]') && esMonto(e)) continue;
      if (libre(e)) ents.push(e);
    } });
    ents.sort((a, b) => a.start - b.start);
    let out = '', cur = 0;
    for (const e of ents) {
      if (e.start < cur) continue;
      out += t.slice(cur, e.start) + e.rep;
      cur = e.end;
    }
    return out + t.slice(cur);
  }

  function tablaMarkdown(titulo) {
    const filas = [...tabla.entries()].map(([et, v]) => '| ' + et + ' | ' + String(v.real).replace(/\|/g, '/') + ' | ' + v.tipo + ' |');
    return ['# Correspondencias — ' + titulo, '',
      '**Uso interno. No compartir junto con el expediente seudonimizado.**', '',
      'Para volver a poner los nombres reales en un texto (por ejemplo, un proyecto de despacho), reemplazá cada seudónimo por su nombre.', '',
      '| Seudónimo | Dato real | Origen |', '|---|---|---|', ...filas, ''].join('\n');
  }

  return { registrar, texto, tablaMarkdown, cantidad: () => tabla.size, terceros: () => nTercero + nMenor };
}
