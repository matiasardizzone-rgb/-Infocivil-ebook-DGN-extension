// probar-seudonimizar.mjs — Prueba de src/lib/seudonimizar.js con datos
// INVENTADOS (nombres ficticios, DNI y CUIL del rango 99.xxx.xxx, que no
// existe), en el formato en que LEX100 da los intervinientes: partes
// «APELLIDO NOMBRES», letrados «NOMBRES APELLIDO», peritos con ellos mismos
// como letrado (los peritos, como magistrados y funcionarios, no se tapan). Termina con error si queda algún dato personal (control de
// fugas) o si se tapa algo que no es un dato personal.
//
// No poner acá datos de expedientes reales.
//
//   node scripts/probar-seudonimizar.mjs

import { crearSeudonimizador } from '../src/lib/seudonimizar.js';

const exp = { numero: 'CIV 9/2026', intervinientes: [
  { tipo: 'FISCAL', nombre: 'FISCALIA NAC. DE 1RA. INST. N° 99' },
  { tipo: 'ACTOR', nombre: 'GARCIA ROMERO ANA LAURA', letrados: [{ nombre: 'MARTIN EZEQUIEL SOSA', cuil: '20990000013' }] },
  { tipo: 'ACTOR', nombre: 'CARRIZO JUAN PABLO', letrados: [{ nombre: 'VALERIA INES ACOSTA', cuil: '27990000025' }] },
  { tipo: 'DEMANDADO', nombre: 'BENEDETTI HUGO ALBERTO', letrados: [{ nombre: 'RAMIRO JOSE MAYO' }] },
  { tipo: 'DEMANDADO', nombre: 'ASEGURADORA FICTICIA S.A.' },
  { tipo: 'PERITO', nombre: 'FERRARI LORENA PAULA', profesion: 'MEDICINA LEGAL', letrados: [{ nombre: 'FERRARI LORENA PAULA', cuil: '27990000037' }] },
] };

const docs = [
  'Ana Laura García, DNI 99.000.041, CUIL 27-99000041-4, en representación de su hijo menor de edad, Tobías García, y el Sr. Juan Pablo Carrizo, con el patrocinio del Dr. Martín E. Sosa y de la Dra. Valeria Inés Acosta, demandan al Sr. Benedetti, Hugo Alberto Benedetti, y a Aseguradora Ficticia S.A.',
  'Rubros: DAÑO MORAL $ 1.500.000; DAÑO PSÍQUICO $ 2.345.678,50; incapacidad sobreviniente pesos 12.345.678. Tel. 11 4567-8901, (011) 4321-0987 y cel: 15 5555-1234. Dominio KAN814 y AB123CD. Causa: Carrizo s/ Lesiones culposas. La perito Lorena Ferrari informó.',
  // Carátula con coma, aunque LEX100 da los nombres sin coma.
  'En autos «GARCIA ROMERO, ANA LAURA c/ BENEDETTI, HUGO ALBERTO s/ daños y perjuicios».',
  'Por disposición del Sr. Agente Fiscal, Dra. Silvia N. Ledesma. El testigo Esteban Molina manifestó que vio a García. Los tratados con jerarquía constitucional. Sr. Benedetti reconoció. Carrizo y Benedetti chocaron en Zárate.',
  // Peritos: quedan con su nombre (el de LEX100 y el que el texto presenta
  // como perito). Un tercero cerca de la palabra «perito» se tapa igual.
  // Nombre pegado a la palabra anterior por la extracción del PDF, y un
  // apellido que es también un mes (no se tapa dentro de una fecha).
  'Circulaban, el coactorCarrizo como conductor. El Dr. Mayo alegó. CSJN, 7 de mayo de 2023.',
  // Nombres de pila delante del apellido pegado, matrícula y domicilios de los letrados.
  'Agravia la suma a favor del coactor Juan PabloCarrizo y elcoactorJuan Pablo Carrizo. Tratamiento para la Sra. carrizo.',
  'Dr. Martín Ezequiel Sosa, T° 76 F° 183 C.P.A.C.F., manteniendo domicilio legal en la Diagonal Norte Nº 9119 piso 4º Dpto. "407" CABA, Nº de teléfono. Abogada, Tº 99 Fº 141 del CPACF, con domiciliolegalconstituidoen lacalleFalsaInventada9353, zona 56.',
  'El perito contador Raúl Benítez presentó su informe. La Dra. Ferrari, Lorena acompañó estudios. El perito dijo que el Sr. Ramiro Quiroga estaba presente.',
];

// Lo que NO debe quedar (datos personales) y lo que SÍ debe quedar (no son datos personales).
const NO_DEBE = ['GARCIA', 'ROMERO', 'ANA LAURA', 'CARRIZO', 'JUAN PABLO', 'BENEDETTI', 'HUGO', 'SOSA', 'MARTIN', 'ACOSTA', 'VALERIA',
  'TOBIAS', 'QUIROGA', 'MOLINA', 'COACTORCARRIZO', 'DR. MAYO', 'RAMIRO JOSE', 'PABLOCARRIZO', 'SRA. CARRIZO', '9119', '9353', 'INVENTADA', 'T° 76', 'F° 183', 'TO 99', '99.000.041', '99000041', '4567-8901', '4321-0987', '5555-1234', 'KAN814', 'AB123CD'];
const DEBE = ['DAÑO MORAL', 'DAÑO PSÍQUICO', '$ 1.500.000', '$ 2.345.678,50', 'pesos 12.345.678', 'Lesiones culposas', 'Agente Fiscal',
  'jerarquía constitucional', 'Zárate', 'Aseguradora Ficticia S.A.', 'NNyA 1', 'PERSONA 1', 'ACTOR 1', 'ACTOR 2', 'DEMANDADO',
  'La perito Lorena Ferrari informó', 'perito contador Raúl Benítez', 'Ferrari, Lorena', '7 de mayo de 2023', 'el coactor ACTOR 2 como', 'del coactor ACTOR 2 y elcoactor ACTOR 2.', 'C.P.A.C.F.', '[MATRÍCULA]', '[DOMICILIO]'];

const s = crearSeudonimizador(exp);
docs.forEach(d => s.registrar(d));
const salida = docs.map(d => s.texto(d)).join('\n\n');
const plano = salida.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const fugas = NO_DEBE.filter(x => plano.includes(x));
const tapados = DEBE.filter(x => !salida.includes(x));
console.log(salida + '\n');
console.log('Fugas: ' + (fugas.join(', ') || 'ninguna'));
console.log('Tapado de más: ' + (tapados.join(', ') || 'nada'));
process.exit(fugas.length || tapados.length ? 1 : 0);
