// daor-motor.js — Detectores de entidades de daor (anonimizador de SYTEC).
//
// Copiados sin cambios de daor v1.1.0 (gitsytec 20233280187/Daor, index.html,
// commit 05ddb3a). Si daor mejora sus reglas, se vuelven a copiar de ahí.
// Lex100 los usa para la exportación seudonimizada (ver seudonimizar.js):
// nombres de terceros, DNI/CUIT/CUIL y domicilios, y las zonas protegidas
// (fechas, citas «conf.», referencias legales).

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const STOP_WORDS = new Set([
  'Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Setiembre','Octubre','Noviembre','Diciembre',
  'Lunes','Martes','Miércoles','Miercoles','Jueves','Viernes','Sábado','Sabado','Domingo',
  'Argentina','Buenos','Aires','Capital','Federal','Nación','Nacional','República','Provincia',
  'Pública','Publica','Colegio','Abogados','Centro','Comunicación','Comunicacion',
  'Ciudad','Autónoma','Autonoma','CABA','Río','Rio','Plata',
  'Cámara','Camara','Juzgado','Tribunal','Corte','Suprema','Sala','Secretaría','Secretaria',
  'Fiscalía','Fiscalia','Defensoría','Defensoria','Poder','Judicial','Civil','Comercial','Penal',
  'Laboral','Contencioso','Administrativo','Familia','Fuero','Foro',
  'Código','Codigo','Constitución','Constitucion','Ley','Decreto','Resolución','Resolucion',
  'Acordada','Reglamento','Estatuto','Convención','Convencion','Pacto','Tratado',
  'Expediente','Causa','Autos','Sentencia','Auto','Acuerdo','Acta',
  'Artículo','Articulo','Inciso','Apartado','Capítulo','Capitulo','Título','Titulo',
  'Por','Para','Que','Pero','Como','Sin','Embargo','Asimismo','Además','Ademas',
  'Considerando','Resulta','Resuelvo','Visto','Vistos','Atento','Conforme',
  'Si','Sí','No','Esta','Este','Estos','Estas','Aquel','Aquella','Aquellos','Aquellas',
  'Tal','Cual','Quien','Quienes','Cuyo','Cuya','Cuyos','Cuyas',
  'Doctor','Doctora','Señor','Señora','Don','Doña','Dona',
  'Dr','Dra','Sr','Sra','Srta','Sres','Sras',
  'El','La','Los','Las','Le','Les','Lo','Su','Sus','Mi','Mis','Tu','Tus',
  'Un','Una','Unos','Unas',
  'Dios','Patria',
  'Sociedad','Asociación','Asociacion','Fundación','Fundacion','Empresa','Compañía','Compania',
  'SA','SRL','SAS','SAU','SACI','SACIF',
  'Internet','Web','Email','Mail',
  // Conceptos jurídicos que aparecen capitalizados y NO son nombres
  'Justicia','Derecho','Derechos','Doctrina','Jurisprudencia','Norma','Normativa',
  'Estado','Gobierno','Administración','Administracion','Ministerio',
  'Recurso','Recursos','Apelación','Apelacion','Casación','Casacion','Queja',
  'Demanda','Contestación','Contestacion','Reconvención','Reconvencion',
  'Honorarios','Costas','Costos','Daños','Perjuicios','Indemnización','Indemnizacion',
  'Contrato','Convenio','Mandato','Poder','Cesión','Cesion','Donación','Donacion',
  'Sucesión','Sucesion','Herencia','Legado','Testamento',
  'Inmueble','Mueble','Propiedad','Posesión','Posesion','Dominio',
  'Capital','Interés','Interes','Intereses','Mora','Pago','Cobro',
  'Persona','Personas','Físicas','Fisicas','Jurídicas','Juridicas',
  'Hecho','Hechos','Acto','Actos','Acción','Accion','Acciones',
  'Prueba','Pruebas','Testimonial','Documental','Pericial','Informativa','Confesional',
  'Audiencia','Vista','Traslado','Notificación','Notificacion','Cédula','Cedula',
  'Domicilio','Constituido','Real','Procesal','Electrónico','Electronico',
  'Cuestión','Cuestion','Cuestiones','Materia','Objeto','Sujeto','Sujetos',
  'Plazo','Término','Termino','Vencimiento','Caducidad','Prescripción','Prescripcion',
  'Verosimilitud','Peligro','Demora','Cautelar','Medida','Medidas',
  'Sentencia','Resolución','Resolucion','Pronunciamiento','Fallo','Decisión','Decision',
  'Confirma','Revoca','Modifica','Rechaza','Admite','Hace','Lugar',
  'Honorable','Honorables',
  'Nombre','Nombres','Apellido','Apellidos',
  'Año','Años','Mes','Meses','Día','Dia','Días','Dias',
  'Causa','Causas','Sumario','Sumarios',
  'Texto','Documento','Documentos','Original','Anonimizado'
]);

const NAME_TRIGGERS = [
  // Tratamientos
  'Sr\\.?', 'Sra\\.?', 'Srta\\.?', 'Don', 'Doña', 'Dr\\.?', 'Dra\\.?',
  'Lic\\.?', 'Ing\\.?', 'Arq\\.?', 'Cdor\\.?', 'Cdora\\.?', 'Esc\\.?',
  // Roles procesales
  '[Aa]ctor', '[Aa]ctora', '[Dd]emandado', '[Dd]emandada', '[Dd]emandante',
  '[Rr]econviniente', '[Tt]ercero', '[Tt]ercera', '[Tt]erceros',
  '[Dd]enunciante', '[Dd]enunciado', '[Dd]enunciada',
  '[Qq]uerellante', '[Qq]uerellado', '[Qq]uerellada',
  '[Cc]ompareciente', '[Pp]resentante', '[Pp]eticionante', '[Rr]ecurrente',
  '[Ee]l nombrado', '[Ll]a nombrada', '[Ee]l causante', '[Ll]a causante',
  '[Ii]mputado', '[Ii]mputada', '[Cc]ondenado', '[Cc]ondenada',
  '[Aa]pelante', '[Aa]pelada', '[Aa]pelado',
  '[Aa]utorizad[oa]', '[Aa]poderad[oa]', '[Mm]andatari[oa]',
  '[Cc]ausante', '[Vv]íctima', '[Vv]ictima',
  '[Bb]eneficiari[oa]', '[Cc]esionari[oa]', '[Cc]edente',
  '[Hh]eredero', '[Hh]eredera', '[Ll]egatari[oa]',
  '[Aa]rrendatari[oa]', '[Ll]ocatari[oa]', '[Ll]ocador', '[Ll]ocadora',
  '[Aa]dquirente', '[Cc]omprador', '[Cc]ompradora',
  '[Vv]endedor', '[Vv]endedora',
  '[Dd]eudor', '[Dd]eudora', '[Aa]creedor', '[Aa]creedora',
  '[Ff]iador', '[Ff]iadora', '[Gg]arante',
  // Profesionales
  '[Pp]erito', '[Pp]erita',
  '[Ll]etrado', '[Ll]etrada',
  '[Aa]bogado', '[Aa]bogada',
  '[Cc]ontador', '[Cc]ontadora',
  '[Mm]édico', '[Mm]edico', '[Mm]édica', '[Mm]edica',
  '[Ee]scribano', '[Ee]scribana',
  '[Pp]rocurador', '[Pp]rocuradora',
  '[Dd]efensor', '[Dd]efensora',
  '[Ff]iscal',
  '[Jj]uez', '[Jj]ueza', '[Jj]ueces',
  '[Mm]agistrado', '[Mm]agistrada',
  '[Pp]residente', '[Pp]residenta',
  '[Ss]ecretario', '[Ss]ecretaria',
  '[Pp]rosecretario', '[Pp]rosecretaria',
  '[Cc]amarista', '[Mm]inistro', '[Mm]inistra',
  '[Tt]estigo',
  '[Ff]uncionario', '[Ff]uncionaria', '[Aa]gente', '[Oo]ficial',
  '[Cc]omisario', '[Ss]argento', '[Ii]nspector', '[Ii]nspectora',
  '[Tt]itular', '[Pp]ropietario', '[Pp]ropietaria',
  '[Rr]epresentante', '[Aa]siste a', '[Pp]atrocina a',
  // Vínculos
  '[Ee]sposa', '[Ee]sposo',
  '[Cc]ónyuge', '[Cc]onyuge',
  '[Hh]ijo', '[Hh]ija',
  '[Pp]adre', '[Mm]adre',
  '[Hh]ermano', '[Hh]ermana',
  '[Cc]oncubino', '[Cc]oncubina', '[Cc]onviviente',
  '[Pp]ariente', '[Tt]utor', '[Tt]utora', '[Cc]urador', '[Cc]uradora',
  '[Aa]buelo', '[Aa]buela', '[Nn]ieto', '[Nn]ieta',
  '[Pp]rimo', '[Pp]rima', '[Tt]ío', '[Tt]ía', '[Tt]io', '[Tt]ia',
  '[Ss]obrino', '[Ss]obrina',
  '[Yy]erno', '[Nn]uera', '[Ss]uegro', '[Ss]uegra', '[Cc]uñad[oa]'
];

const VERB_TRIGGERS = [
  'manifestó','manifesto','manifiesta',
  'declaró','declaro','declara',
  'expresó','expreso','expresa',
  'sostuvo','sostiene',
  'refirió','refirio','refiere',
  'expuso','expone',
  'dijo','dice',
  'señaló','senalo','señala',
  'argumentó','argumento','argumenta',
  'aseveró','asevera',
  'comparece','compareció','comparecio',
  'indicó','indico','indica',
  'agregó','agrego','agrega','añadió','añadio','añade',
  'firmó','firmo','firma','suscribió','suscribio','suscribe',
  'reconoce','reconoció','reconocio',
  'admite','admitió','admitio',
  'niega','negó','nego',
  'contestó','contesto','contesta',
  'apela','apeló','apelo',
  'recurre','recurrió','recurrio',
  'solicita','solicitó','solicito',
  'requiere','requirió','requirio',
  'denuncia','denunció','denuncio',
  'demanda','demandó','demando',
  'promueve','promovió','promovio',
  'interpone','interpuso',
  'inicia','inició','inicio',
  'falleció','fallecio','falleciera'
];

function initialsOf(name) {
  return name.split(/\s+/)
    .filter(function (w) { return w.length > 0; })
    .map(function (w) {
      const lower = w.toLowerCase();
      // Conservar partículas realmente escritas en minúscula ("de"), pero
      // inicializar palabras capitalizadas que forman parte del apellido ("La").
      if (w === lower && ['de','del','la','los','las','y','e','da','do','von','van','di'].indexOf(lower) >= 0) {
        return lower;
      }
      return w.charAt(0).toUpperCase() + '.';
    }).join(' ');
}

function initials(fullName) {
  if (fullName.indexOf(',') >= 0) {
    const parts = fullName.split(',').map(function (s) { return s.trim(); });
    return initialsOf(parts[0]) + ', ' + initialsOf(parts[1]);
  }
  return initialsOf(fullName);
}

function detectDates(text) {
  const ranges = [];
  const add = function (m, len) {
    ranges.push({ start: m.index, end: m.index + (len || m[0].length) });
  };

  // DD/MM/YYYY  DD-MM-YYYY  DD.MM.YYYY  DD/MM/YY
  const numericPat = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/g;
  let m;
  while ((m = numericPat.exec(text)) !== null) add(m);

  // DD de MES de YYYY  ·  DD de MES del YYYY
  const monthPat = /\b\d{1,2}\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+\d{4}\b/gi;
  while ((m = monthPat.exec(text)) !== null) add(m);

  // MES de YYYY (sin día explícito)
  const monthYearPat = /\b(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+(?:de|del)\s+\d{4}\b/gi;
  while ((m = monthYearPat.exec(text)) !== null) add(m);

  // Año aislado entre comas o paréntesis: "del 2024", "año 2024"
  const yearPat = /\b(?:año|del|en\s+el\s+año)\s+(\d{4})\b/gi;
  while ((m = yearPat.exec(text)) !== null) add(m);

  return ranges;
}

function isInProtectedRange(start, end, ranges) {
  return ranges.some(function (r) {
    return (start >= r.start && start < r.end) ||
           (end > r.start && end <= r.end) ||
           (start <= r.start && end >= r.end);
  });
}

function detectDNI(text) {
  const found = [];
  const pat1 = /\b(D\.?N\.?I\.?|L\.?E\.?|L\.?C\.?|C\.?I\.?|Pasaporte|CUIT|CUIL)\s*(N°|Nº|n°|nº|N\.°|nro\.?|número|numero)?\s*:?\s*([\d\.\-]{7,15})\b/gi;
  let m;
  while ((m = pat1.exec(text)) !== null) {
    const digits = m[3].replace(/[^\d]/g, '');
    if (digits.length >= 7 && digits.length <= 11) {
      found.push({ type: 'dni', original: m[0], replacement: m[1] + ' XXX', start: m.index, end: m.index + m[0].length });
    }
  }
  const pat2 = /\b(\d{1,2}\.\d{3}\.\d{3})\b/g;
  let m2;
  while ((m2 = pat2.exec(text)) !== null) {
    const idx = m2.index;
    const overlap = found.some(function (e) { return idx >= e.start && idx < e.end; });
    if (overlap) continue;
    found.push({ type: 'dni', original: m2[1], replacement: 'XXX', start: idx, end: idx + m2[1].length });
  }
  return found;
}

function detectDomicilios(text) {
  const found = [];
  const addNonOverlapping = function (ent) {
    const overlap = found.some(function (e) {
      return (ent.start >= e.start && ent.start < e.end) ||
             (ent.end > e.start && ent.end <= e.end) ||
             (ent.start <= e.start && ent.end >= e.end);
    });
    if (!overlap) found.push(ent);
  };

  const streetPat = /\b((?:[Cc]alle|[Aa]v(?:da)?\.?|[Aa]venida|[Pp]asaje|[Pp]aseo|[Rr]uta(?:\s+(?:[Nn]acional|[Pp]rovincial))?|[Bb]oulevard|[Bb]vard\.?|[Dd]iagonal|[Cc]amino)(?:\s+(?:[Aa]v(?:da)?\.?|[Aa]venida))?\s+(?:[A-ZÁÉÍÓÚÑ][\wÁÉÍÓÚÑáéíóúñ.'\-]*\s+){1,5}(?:(?:N°|Nº|n°|nº|N\.\s*°|nro\.?)\s*)?\d{1,5}(?:\s+bis)?(?:[\s,]+(?:piso|pi\.|p\.|dpto|depto|departamento|of\.?|oficina|local|U\.?F\.?)\s*\.?\s*[°º]?\s*[\dA-Za-z]{1,8})*)/g;

  let m;
  while ((m = streetPat.exec(text)) !== null) {
    const original = m[1].trim().replace(/[,.;]+$/, '');
    addNonOverlapping({ type: 'address', original: original, replacement: 'XXX', start: m.index, end: m.index + original.length });
  }

  const cpPat = /\b[CB]\d{4}[A-Z]{3}\b/g;
  let mc;
  while ((mc = cpPat.exec(text)) !== null) {
    addNonOverlapping({ type: 'address', original: mc[0], replacement: 'XXX', start: mc.index, end: mc.index + mc[0].length });
  }
  return found;
}

function detectNombres(text) {
  const found = [];

  const tryAdd = function (ent) {
    const overlap = found.some(function (e) {
      return (ent.start >= e.start && ent.start < e.end) ||
             (ent.end > e.start && ent.end <= e.end) ||
             (ent.start <= e.start && ent.end >= e.end);
    });
    if (!overlap) found.push(ent);
  };

  // 1. Después de triggers de tratamiento / rol procesal / profesión / vínculo
  const triggerPat = new RegExp(
    '\\b(?:' + NAME_TRIGGERS.join('|') + ')\\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ\\-\']+(?:\\s+(?:de|del|la|los|las|y)\\s+|\\s+)?(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ\\-\']+\\s*){0,4})',
    'g'
  );
  let m;
  while ((m = triggerPat.exec(text)) !== null) {
    const name = m[1].trim().replace(/[,.;:]$/, '');
    const words = name.split(/\s+/);
    if (words.some(function (w) { return STOP_WORDS.has(w); })) continue;
    if (name.length < 3) continue;
    const idx = text.indexOf(name, m.index);
    if (idx < 0) continue;
    tryAdd({ type: 'name', original: name, replacement: initials(name), start: idx, end: idx + name.length });
  }

  // 2. Formato "APELLIDO, Nombre" (apellido en mayúsculas + coma + nombre capitalizado)
  const pat2 = /\b([A-ZÁÉÍÓÚÑ]{2,}(?:[\-\s][A-ZÁÉÍÓÚÑ]{2,})*),\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+){0,3})/g;
  let m2;
  while ((m2 = pat2.exec(text)) !== null) {
    const last = m2[1].trim();
    const first = m2[2].trim();
    if (STOP_WORDS.has(last) || last.length < 3) continue;
    if (['CABA','UBA','UNLP','UNT','UNL','CNV','AFIP','ANSES','INDEC','PEN','BCRA','VISTO','VISTOS','CONSIDERANDO','RESUELVO','OTROSI','OTROSÍ'].indexOf(last) >= 0) continue;
    const original = m2[0];
    const replacement = last.charAt(0) + '., ' + initialsOf(first);
    tryAdd({ type: 'name', original: original, replacement: replacement, start: m2.index, end: m2.index + original.length });
  }

  // 3. Secuencias de 2+ palabras capitalizadas con conectores opcionales
  const pat3 = /\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+(?:\s+(?:de|del|la|los|las|y)\s+|\s+)[A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+(?:\s+(?:de|del|la|los|las|y|[A-ZÁÉÍÓÚÑ][a-záéíóúñ\-']+))*)/g;
  let m3;
  while ((m3 = pat3.exec(text)) !== null) {
    const name = m3[1].trim();
    const words = name.split(/\s+/);
    const capWords = words.filter(function (w) { return /^[A-ZÁÉÍÓÚÑ]/.test(w); });
    if (capWords.length < 2) continue;
    if (capWords.some(function (w) { return STOP_WORDS.has(w); })) continue;
    if (name.length < 4) continue;
    tryAdd({ type: 'name', original: name, replacement: initials(name), start: m3.index, end: m3.index + name.length });
  }

  // 4. Nombre seguido de verbo declarativo: "Juan Pérez manifestó"
  const verbPat = new RegExp(
    '\\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ\\-\']+(?:\\s+(?:de|del|la|los|las|y)\\s+|\\s+)(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ\\-\']+\\s*){0,3})\\s+(?:' + VERB_TRIGGERS.join('|') + ')\\b',
    'g'
  );
  let m4;
  while ((m4 = verbPat.exec(text)) !== null) {
    const name = m4[1].trim();
    const words = name.split(/\s+/);
    const capWords = words.filter(function (w) { return /^[A-ZÁÉÍÓÚÑ]/.test(w); });
    if (capWords.length < 2) continue;
    if (capWords.some(function (w) { return STOP_WORDS.has(w); })) continue;
    if (name.length < 4) continue;
    const idx = text.indexOf(name, m4.index);
    if (idx < 0) continue;
    tryAdd({ type: 'name', original: name, replacement: initials(name), start: idx, end: idx + name.length });
  }

  // 5. Nombres TODO EN MAYÚSCULAS sin coma: "JUAN CARLOS PÉREZ"
  // Útil para encabezados de sentencias y firmas en mayúsculas.
  const pat5 = /\b([A-ZÁÉÍÓÚÑ]{2,}(?:[\-\s](?:DE|DEL|LA|LOS|LAS|Y)\s+|[\-\s])[A-ZÁÉÍÓÚÑ]{2,}(?:[\-\s](?:DE|DEL|LA|LOS|LAS|Y|[A-ZÁÉÍÓÚÑ]{2,}))*)\b/g;
  let m5;
  const ALLCAPS_BLACKLIST = ['CABA','UBA','UNLP','UNT','UNL','CNV','AFIP','ANSES','INDEC','PEN','BCRA',
    'VISTO','VISTOS','CONSIDERANDO','RESUELVO','RESULTA','RESUELVE','SENTENCIA','EXPEDIENTE',
    'AUTOS','CAUSA','BUENOS','AIRES','CIUDAD','AUTÓNOMA','AUTONOMA','REPÚBLICA','REPUBLICA','ARGENTINA',
    'PODER','JUDICIAL','CÁMARA','CAMARA','NACIONAL','NACION','NACIÓN','APELACIONES','APELACION','APELACIÓN',
    'JUZGADO','TRIBUNAL','CORTE','SUPREMA','SALA','SECRETARÍA','SECRETARIA','FISCALÍA','FISCALIA',
    'DEFENSORÍA','DEFENSORIA','MINISTERIO','PÚBLICO','PUBLICO','PROVINCIA','MUNICIPIO',
    'CIVIL','COMERCIAL','PENAL','LABORAL','CONTENCIOSO','ADMINISTRATIVO','FAMILIA',
    'DAÑOS','PERJUICIOS','COBRO','PESOS','DIVORCIO','SUCESIÓN','SUCESION','ALIMENTOS',
    'ACUERDO','ACTA','OTROSÍ','OTROSI','POR','TANTO','DE','LA','EL','LOS','LAS','SAN','SANTA',
    'CÓDIGO','CODIGO','LEY','DECRETO','RESOLUCIÓN','RESOLUCION','ARTÍCULO','ARTICULO',
    'IMPUESTO','GANANCIAS','VALOR','AGREGADO'];
  while ((m5 = pat5.exec(text)) !== null) {
    const name = m5[1].trim();
    const words = name.split(/[\s\-]+/).filter(function (w) { return w.length > 0; });
    if (words.length < 2) continue;
    // Excluir si toda palabra es muy corta (siglas) o está en blacklist
    const mainWords = words.filter(function (w) {
      const upper = w.toUpperCase();
      return ['DE','DEL','LA','LOS','LAS','Y'].indexOf(upper) < 0;
    });
    if (mainWords.length < 2) continue;
    if (mainWords.some(function (w) { return ALLCAPS_BLACKLIST.indexOf(w) >= 0; })) continue;
    if (mainWords.some(function (w) { return w.length < 3; })) continue;
    if (name.length < 6) continue;
    // Reemplazo: iniciales en mayúsculas
    const replacement = words.map(function (w) {
      const upper = w.toUpperCase();
      if (['DE','DEL','LA','LOS','LAS','Y'].indexOf(upper) >= 0) return w.toLowerCase();
      return w.charAt(0) + '.';
    }).join(' ');
    tryAdd({ type: 'name', original: name, replacement: replacement, start: m5.index, end: m5.index + name.length });
  }

  return found;
}

function detectConfCitationRanges(text) {
  const ranges = [];
  const startPattern = /\bconf\.\s*/gi;
  let match;
  while ((match = startPattern.exec(text)) !== null) {
    const start = match.index;
    const contentStart = startPattern.lastIndex;
    const tail = text.substring(contentStart, contentStart + 240);
    const endMatch = /(?:;|\r?\n|\.(?=\s+[A-ZÁÉÍÓÚÑ]|\s*$))/.exec(tail);
    const end = endMatch ? contentStart + endMatch.index + 1 : contentStart + tail.length;
    ranges.push({ start: start, end: end });
    startPattern.lastIndex = Math.max(startPattern.lastIndex, end);
  }
  return ranges;
}

function detectLegalReferenceRanges(text) {
  const ranges = [];
  const addMatches = function (pattern) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
    }
  };

  addMatches(/\bAR\/JUR\/\d+(?:\/\d+)+\b/gi);
  addMatches(/\bAcordadas?\s+(?:N[°ºo.]?\s*)?\d{1,5}\/\d{2,4}(?:\s*(?:,|y)\s*(?:N[°ºo.]?\s*)?\d{1,5}\/\d{2,4})*/gi);
  return ranges;
}

function contextBefore(text, pos, length) {
  return text.substring(Math.max(0, pos - length), pos);
}

export { NAME_TRIGGERS, VERB_TRIGGERS, STOP_WORDS, initials, initialsOf, detectDates, isInProtectedRange, detectDNI, detectDomicilios, detectNombres, detectConfCitationRanges, detectLegalReferenceRanges, contextBefore, escapeRegex };
