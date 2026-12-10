// firma.js — Verificación de firmas electrónicas en PDFs del PJN.
//
// Qué verifica, por cada firma del PDF (como Adobe Reader con los
// certificados del PJN importados como confiables):
//   ✅ Que el certificado del firmante lo emitió la cadena "Autoridad
//      Certificante de Firma Electrónica" → "Autoridad Certificante del
//      Poder Judicial de la Nación" (embebidas abajo), y que estaba vigente
//      a la fecha de la firma.
//   ✅ Integridad: que los bytes firmados del PDF (/ByteRange) no cambiaron
//      — el resumen (hash) coincide con el que guarda la firma — y que la
//      firma criptográfica (RSA) sobre esos datos corresponde a la clave
//      del certificado.
//   ✅ Si después de firmar se agregó algo al PDF (una revisión posterior,
//      por ejemplo otra firma o un sello): se informa aparte; la parte
//      firmada sigue intacta.
//   ❌ NO verifica revocación (los certificados no publican CRL/OCSP).
//
// Si la firma está dentro de un objeto comprimido y no se puede ubicar su
// /ByteRange, se verifica solo el certificado (integridad: 'no_verificable').
//
// Usa `forge` (cargado como script clásico en biblioteca.html, variable global).

const ROOT_CA_PEM = `-----BEGIN CERTIFICATE-----
MIIFyDCCA7CgAwIBAgIBATANBgkqhkiG9w0BAQsFADB0MQswCQYDVQQGEwJBUjEk
MCIGA1UECgwbUG9kZXIgSnVkaWNpYWwgZGUgbGEgTmFjaW9uMT8wPQYDVQQDDDZB
dXRvcmlkYWQgQ2VydGlmaWNhbnRlIGRlbCBQb2RlciBKdWRpY2lhbCBkZSBsYSBO
YWNpb24wIBcNMTYxMjA3MTMzMjI2WhgPMjA1MTA5MTUxMzMyMjZaMHQxCzAJBgNV
BAYTAkFSMSQwIgYDVQQKDBtQb2RlciBKdWRpY2lhbCBkZSBsYSBOYWNpb24xPzA9
BgNVBAMMNkF1dG9yaWRhZCBDZXJ0aWZpY2FudGUgZGVsIFBvZGVyIEp1ZGljaWFs
IGRlIGxhIE5hY2lvbjCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAL7v
AjMeBGB6DUsuScLq4AM60tEFF+t7dhVPKmLw1FsqbnVsXqTZp7a7m9yq3z2Ea7D0
flQFbSqbajR4PVsnF0H7abEen95jUNDagid+gmpdwag4tU1WNl5nVquwd4ykaIqB
8FI+BpFCrNJT89LJ6QxtWKAyid42ilokZkaduHBy086X+kLFnD1sBFzpvvwz3n+I
+slP3OJwotMReDeadcy952JH6/pObliSbRlhPuiW3EYKww16NGtfNjEsIGZQee8E
QzvnDFQkoDVKpitOXK3f6descoHV5ZRElX5BMjDOWd3Zxz92PSjoCO8Nv+b0loPE
P2w/GE+Ciw/ou+ytyGPN5wZfQL51cWmmqj55hxnQ0Pdv6bV+kc6ggzPb9tqdzQaD
lBuH/v0OsVuXflKcQBzbuOHgNaKj55EZc6wiH36waFDnQdsuYtwnslCVtZQo56DR
pPqYNfBMlp3AzEf5PrjzGBq0fnOE7UWfjxmag0uAl1zaTxXGaBN5H//S/cNj+GiP
gdI9IbvpIkA+c24zJTW8S+zyDZkUZEfuMfTlNRvjCHNSi0wR+dfIZF4XuHESZNCO
q6OyiyZX9fxWXmHrNy7gAFp3vILRm5UtbrqGJR7IY1wQxnPX1ZolT0ZZ4X42YrrZ
15vlY/xZlXXRGkmj2MD0mF3qUnjtqu/RcJvLnq3dAgMBAAGjYzBhMA4GA1UdDwEB
/wQEAwIBBjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR1zrJ9KcKB+ae9FMio
iMpF2vLx9DAfBgNVHSMEGDAWgBR1zrJ9KcKB+ae9FMioiMpF2vLx9DANBgkqhkiG
9w0BAQsFAAOCAgEAZgP3ts6fXyEJiX1/GKuY/AL9Ps4BYVHjK9rLT6bc94s2Puwv
/DUY8bxIMSUN+a/wftU3/XSthfWck6rAhf1pK5IzZ9n8YZQxldsN4WfQr1hIY/pi
w9s+2Z5DoFFf764AmeMnSeF7AE8ALefis8M+ET+aJZN9ubGHjBhx8ZPZLvNNYOwS
mg3gQdFEBY7cvtZsoE/psEFV90TU9Vl8AAdMh0WF2vXhgiejNspkbwNQmqJ4U5LX
7+yqxFOP5qNYnUyEvDazsVCcaCpGjXvxslYBuZgxujasY2SxR+0LZiWm3nau7rZl
5l01066U+oOjYi+x5xGmpSKwu1LQxS4EpZC6uzvLzAYxFf/OfuJbOZh6RkFomkK2
d9hO2NyKYIqizdHHNeg/i++K7F72uu9lyTn+JI8D92vNW2VTnyKNmxBkTZpqPmqN
pWDP0QjlFRpPfYvZhOMe+7S/jolhptS3BpRKGzG0CSLT57KtOfmXRtTOntr+qvut
l+d9d+HYrHoipJIaS/fbSQ89cqd83bypu6Xn6NTz5aJl6yuEniG8PHCdQh/D8agy
RX+OpJC3LC8a384CcPiPAQ/mamXw+kfW1QhokyRQ1MCyPx4t8SWyDrVQ+NY3J0l3
3e5Vg90dztRvqnq2a2pa6Nk92DoW5XO3F/1DXuGxU04LbI1NvMRoTWv5mG4=
-----END CERTIFICATE-----`;

const SIGNING_CA_PEM = `-----BEGIN CERTIFICATE-----
MIIGMTCCBBmgAwIBAgIBBDANBgkqhkiG9w0BAQsFADB0MQswCQYDVQQGEwJBUjEk
MCIGA1UECgwbUG9kZXIgSnVkaWNpYWwgZGUgbGEgTmFjaW9uMT8wPQYDVQQDDDZB
dXRvcmlkYWQgQ2VydGlmaWNhbnRlIGRlbCBQb2RlciBKdWRpY2lhbCBkZSBsYSBO
YWNpb24wIBcNMTYxMjA3MTQxOTU5WhgPMjA1MTA5MTQxNDE5NTlaMIHZMQswCQYD
VQQGEwJBUjEoMCYGA1UECAwfQ2l1ZGFkIEF1dG9ub21hIGRlIEJ1ZW5vcyBBaXJl
czEkMCIGA1UECgwbUG9kZXIgSnVkaWNpYWwgZGUgTGEgTmFjaW9uMSMwIQYDVQQL
DBpDb25zZWpvIGRlIGxhIE1hZ2lzdHJhdHVyYTEfMB0GA1UECwwWQWRtaW5pc3Ry
YWNpb24gR2VuZXJhbDE0MDIGA1UEAwwrQXV0b3JpZGFkIENlcnRpZmljYW50ZSBk
ZSBGaXJtYSBFbGVjdHJvbmljYTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoC
ggIBAMcSCtw62qrpehcujcg7tlMnkgTnaTS/Q327NcqTX6ksTYWRfxxpa4qtwN8O
9MqSyZxQyzz6HaJNDo9hqCJopaS/NAi9lb5MyZtAaVaASY3E9crWGNH6qp49jvMM
W4tlEukCWVPn+a9ZmSp61LFUr0Nz3F8C4lZy1NMtY8zeRSYSzskUzaIzc2kVwfkx
4WyDiCuUpRDdcgeh4/JBW4GDqZmPpqTmg0O40CUTCMPhwR7ZI3khcLnpAk7+iHuX
LcpFhgHqCZiw/pJplE/2OkpyppzLv2O6gqQB0S8eztV5OUx1THa+u3qR3m1oW6NT
62a8nGYRhB7xWAKa4sJ3Y0Q3IPeE3CUirEA3GHJV4sAdxAGRcVgpsERCFn4ZmvLb
9Jmn/FnWfP/TEShlljyFMvyZCqXFOGhdj7Qc4MwzeoiLTcsEQp0f6MB5K8g7Gxbi
zB6jdbnhFrQ1fSFQqk6VBpN1ZquH1FmwDY+2Qn5MxpVhCc3Juu5KVNoiw5BVArXz
80/1+suomBWiAT7RUP4BIGMjD90Tv2a+hB4KyAYKqysl8qW1eIcSlK8MPzLiGgTz
/7l7CAPAll02QBnDkSW7EQ/MgdpJLIhRCOX5JmYNbdr9IiaDI3Sbh5Fk7VDP2amO
caINmTo8SkV0BdjJXbDMIcb3EAlyMGA2Bq2k0rxHzb0B2dCdAgMBAAGjZjBkMA4G
A1UdDwEB/wQEAwIBhjASBgNVHRMBAf8ECDAGAQH/AgEAMB0GA1UdDgQWBBRwkKvg
lx56XayrwRgxkLCDV71z9zAfBgNVHSMEGDAWgBR1zrJ9KcKB+ae9FMioiMpF2vLx
9DANBgkqhkiG9w0BAQsFAAOCAgEAPftvMOsLDtziz1beHdKAyokf21RDG4F3StVP
uSNfsWPe8pla6jj2U0941k+xKlruMY5LvjLE6Y3DJeNVvBI92JKwNe3xO/xVizNQ
7QNXBVyzX8qj+sEUbtB484/rhko5rLLfIDmQ8YbMKaOb4dl0XZ5XZ15pgEIkici3
JaeSgw9BInQST/VUSSl8BAcQvCXphoi92Ygtu3XzNz1V+2QAMCeBmxm1np3cLU8R
vZ+P++kRyLfiwxG5Ej9yvYRoTGUNukJnIN3Rl4/f1qyFxhZ245jKAvdO0aePZrwo
SqbmSj1YCGsgoMxUfgi+cpJOcZHSTHY4nyRx0pdLqDn7V7EFdHnynjjM9w846MEK
EjfcsaeK2v0rH3dJmpfCkAm8sig8sG8V1k4wIoz5KK1lSEvUfdJQHcJFJxaPuudD
4ge3FJKNCXYF6T++4ZRAps1YsK9jgl4ez7lP5Qm16td1uTA94FWLkziAN7Z1vzvi
IMXEibCrbszRRrcrYVA8MEfIx5c+kBLbuVOqH5lv0S34TrhsX0QRZ5jRkbJP5sn+
F7avYFKZEAai7v2csjEGUzJFr54FQF/Zv/dV06L3XdmQz+xFZv9MB21V/1QYozxg
fN3ORVocsA/9QmjajKCUMvQLjpTfKz9Z8S9Of4xpJNryipqlbSXyeivXE3znw5E4
nUpRD58=
-----END CERTIFICATE-----`;

let _rootCert = null, _signingCaCert = null, _caStore = null;

function init() {
  if (_caStore) return;
  _rootCert = forge.pki.certificateFromPem(ROOT_CA_PEM);
  _signingCaCert = forge.pki.certificateFromPem(SIGNING_CA_PEM);
  _caStore = forge.pki.createCaStore([ROOT_CA_PEM]);
}

// Convierte un ArrayBuffer a "binary string" (1 byte = 1 char code),
// el formato que forge usa internamente para tratar bytes crudos.
function bufferABinaryString(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return s;
}

// Busca bloques de firma (/Contents<hex>) en un texto plano dado (puede ser
// el PDF crudo, o el contenido ya descomprimido de un stream).
//
// Nota de diseño: NO buscamos "cerca de /ByteRange" con una ventana de
// caracteres — probamos eso primero y falló con firmas reales, porque el
// campo /Contents (que incluye los certificados embebidos) puede pesar
// varios miles de caracteres en hexadecimal y quedar a 15.000+ caracteres
// de distancia de /ByteRange según el orden en que el firmador escribió el
// diccionario. En cambio, "/Contents<hex largo>" es en la práctica siempre
// el valor de una firma (las referencias normales a contenido de página son
// "/Contents N G R", una referencia indirecta, nunca un string hexadecimal
// inline) — así que alcanza con buscarlo directamente en todo el archivo.
function buscarBloquesEnTexto(binaryStr) {
  const bloques = [];
  const re = /\/Contents\s*<([0-9A-Fa-f\s]{200,})>/g;
  let m;
  while ((m = re.exec(binaryStr)) !== null) {
    // inicio: posición del '<'; fin: posición siguiente al '>' — es el hueco
    // que deja afuera el /ByteRange de esa firma.
    const inicio = m.index + m[0].indexOf('<');
    bloques.push({ contentsHex: m[1].replace(/\s+/g, ''), inicio, fin: m.index + m[0].length });
  }
  return bloques;
}

// Intenta descomprimir con DecompressionStream (formato zlib, que es el que
// usa FlateDecode en PDF) — si el bloque no es Flate válido, falla y se
// descarta en silencio. Usamos esto como red de seguridad para encontrar
// firmas que quedaron dentro de un object stream comprimido, donde el
// escaneo de texto plano no las puede ver.
async function intentarInflar(bytes) {
  try {
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch (e) {
    return null;
  }
}

// Extrae todos los segmentos "stream ... endstream" del PDF crudo (a nivel
// de bytes, sin interpretar la estructura de objetos — heurística simple
// pero efectiva) para poder intentar descomprimirlos uno por uno.
function extraerSegmentosStream(bytes) {
  const marcador = 'stream';
  const fin = 'endstream';
  const segmentos = [];
  // Trabajamos sobre la representación en binary-string para poder usar
  // indexOf con seguridad byte a byte.
  let texto = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    texto += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  let pos = 0;
  while (true) {
    const i1 = texto.indexOf(marcador, pos);
    if (i1 === -1) break;
    // El contenido real empieza después del salto de línea que sigue a "stream"
    let inicio = i1 + marcador.length;
    if (texto[inicio] === '\r') inicio++;
    if (texto[inicio] === '\n') inicio++;
    const i2 = texto.indexOf(fin, inicio);
    if (i2 === -1) break;
    let finContenido = i2;
    if (texto[finContenido - 1] === '\n') finContenido--;
    if (texto[finContenido - 1] === '\r') finContenido--;
    segmentos.push({ start: inicio, end: finContenido });
    pos = i2 + fin.length;
  }
  return { texto, segmentos };
}

// Búsqueda de respaldo: descomprime cada stream del PDF y busca la firma
// adentro. Solo se usa si el escaneo de texto plano no encontró nada.
async function buscarBloquesDescomprimiendo(bytes) {
  const { segmentos } = extraerSegmentosStream(bytes);
  const bloques = [];
  for (const seg of segmentos) {
    const trozo = bytes.subarray(seg.start, seg.end);
    if (trozo.length < 8 || trozo.length > 4_000_000) continue; // saltar streams gigantes (imágenes escaneadas, etc.)
    const inflado = await intentarInflar(trozo);
    if (!inflado) continue;
    let textoInflado = '';
    const chunk = 0x8000;
    for (let i = 0; i < inflado.length; i += chunk) {
      textoInflado += String.fromCharCode.apply(null, inflado.subarray(i, i + chunk));
    }
    // Dentro de un stream comprimido las posiciones no son las del archivo:
    // sin posición no se puede ubicar su /ByteRange (integridad no verificable).
    const encontrados = buscarBloquesEnTexto(textoInflado).map(x => ({ contentsHex: x.contentsHex, inicio: null, fin: null }));
    if (encontrados.length) bloques.push(...encontrados);
  }
  return bloques;
}

async function extraerBloquesDeFirma(bytes, binaryStr) {
  let bloques = buscarBloquesEnTexto(binaryStr);
  let viaCompresion = false;
  if (!bloques.length) {
    bloques = await buscarBloquesDescomprimiendo(bytes);
    viaCompresion = bloques.length > 0;
  }
  // Señal débil: hay "/ByteRange" en algún lado (crudo o dentro de algún
  // stream) pero no logramos aparear un /Contents válido — lo distinguimos
  // de "no hay firma en absoluto" para no informar un falso negativo.
  const hayIndicioSinConfirmar = !bloques.length && /\/ByteRange/.test(binaryStr);
  return { bloques, viaCompresion, hayIndicioSinConfirmar };
}

function hexABinaryString(hex) {
  let s = '';
  for (let i = 0; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
  return s;
}

function nombreDe(attrs, campo) {
  const a = (attrs || []).find(x => x.shortName === campo || x.name === campo);
  return a ? a.value : null;
}

// ─── CMS / PKCS#7 ───────────────────────────────────────────────────────

const OID = {
  signedData: '1.2.840.113549.1.7.2',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  rsa: '1.2.840.113549.1.1.1',
};
// Algoritmos de resumen: OID → [nombre WebCrypto, nombre forge]
const RESUMENES = {
  '1.3.14.3.2.26': ['SHA-1', 'sha1'],
  '2.16.840.1.101.3.4.2.1': ['SHA-256', 'sha256'],
  '2.16.840.1.101.3.4.2.2': ['SHA-384', 'sha384'],
  '2.16.840.1.101.3.4.2.3': ['SHA-512', 'sha512'],
};
// sha256WithRSAEncryption y parientes: el resumen va implícito en el OID.
const RSA_CON_RESUMEN = {
  '1.2.840.113549.1.1.5': '1.3.14.3.2.26',
  '1.2.840.113549.1.1.11': '2.16.840.1.101.3.4.2.1',
  '1.2.840.113549.1.1.12': '2.16.840.1.101.3.4.2.2',
  '1.2.840.113549.1.1.13': '2.16.840.1.101.3.4.2.3',
};

const oidDe = nodo => forge.asn1.derToOid(nodo.value);
const esContexto = (nodo, n) => nodo && nodo.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && nodo.type === n;

// Lee del SignerInfo lo necesario para comprobar la firma. Devuelve null si
// la estructura no es la esperada (se informa como "no verificable").
function leerSignerInfo(asn1obj) {
  const A = forge.asn1;
  // ContentInfo ::= SEQUENCE { contentType, [0] EXPLICIT SignedData }
  if (oidDe(asn1obj.value[0]) !== OID.signedData) return null;
  const sd = asn1obj.value[1].value[0];
  const signerInfos = sd.value[sd.value.length - 1];
  if (!signerInfos || signerInfos.type !== A.Type.SET || !signerInfos.value.length) return null;
  const si = signerInfos.value[0].value;
  // SignerInfo ::= SEQUENCE { version, sid, digestAlgorithm, [0] signedAttrs OPTIONAL,
  //                           signatureAlgorithm, signature, [1] unsignedAttrs OPTIONAL }
  let k = 2;
  const algResumen = oidDe(si[k++].value[0]);
  let atributos = null;
  if (esContexto(si[k], 0)) atributos = si[k++];
  const algFirma = oidDe(si[k++].value[0]);
  const firma = si[k++].value;

  let resumenFirmado = null, fechaFirma = null, atributosDer = null;
  if (atributos) {
    for (const attr of atributos.value) {
      const tipo = oidDe(attr.value[0]);
      const valor = attr.value[1].value[0];
      if (tipo === OID.messageDigest) resumenFirmado = valor.value;
      if (tipo === OID.signingTime) {
        try {
          fechaFirma = valor.type === A.Type.UTCTIME ? A.utcTimeToDate(valor.value) : A.generalizedTimeToDate(valor.value);
        } catch (e) { /* fecha ilegible: se usa la de hoy */ }
      }
    }
    // Lo que se firma es el conjunto de atributos codificado como SET (no como [0]).
    const comoSet = A.create(A.Class.UNIVERSAL, A.Type.SET, true, atributos.value);
    atributosDer = A.toDer(comoSet).getBytes();
  }
  return { algResumen, algFirma, firma, resumenFirmado, fechaFirma, atributosDer };
}

async function resumenDeRangos(bytes, rango, nombreWebCrypto) {
  const [a, b, c, d] = rango;
  const datos = new Uint8Array(b + d);
  datos.set(bytes.subarray(a, a + b), 0);
  datos.set(bytes.subarray(c, c + d), b);
  const buf = await crypto.subtle.digest(nombreWebCrypto, datos);
  return String.fromCharCode.apply(null, new Uint8Array(buf));
}

// Todos los /ByteRange del archivo (a nivel de texto, como /Contents).
function buscarRangos(binaryStr) {
  const rangos = [];
  const re = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let m;
  while ((m = re.exec(binaryStr)) !== null) rangos.push([+m[1], +m[2], +m[3], +m[4]]);
  return rangos;
}

// Comprueba que el PDF no cambió desde la firma y que la firma es de ese
// certificado. integridad: 'ok' | 'alterado' | 'no_verificable'.
async function verificarIntegridad(bytes, bloque, rango, info, leaf) {
  if (!rango) return { integridad: 'no_verificable', motivoIntegridad: 'No se encontró la porción firmada del PDF (/ByteRange).' };
  if (!info) return { integridad: 'no_verificable', motivoIntegridad: 'Estructura de firma no reconocida.' };
  const [a, b, c, d] = rango;
  if (a !== 0 || b > bloque.inicio + 1 || c < bloque.fin - 1 || c + d > bytes.length) {
    return { integridad: 'alterado', motivoIntegridad: 'La porción firmada del PDF no corresponde a esta firma.' };
  }
  const algResumen = info.algResumen in RESUMENES ? info.algResumen : RSA_CON_RESUMEN[info.algResumen];
  const nombres = RESUMENES[algResumen];
  if (!nombres) return { integridad: 'no_verificable', motivoIntegridad: 'Algoritmo de resumen no soportado (' + info.algResumen + ').' };
  if (!info.atributosDer || !info.resumenFirmado) {
    return { integridad: 'no_verificable', motivoIntegridad: 'La firma no trae el resumen de los datos firmados.' };
  }
  const resumen = await resumenDeRangos(bytes, rango, nombres[0]);
  if (resumen !== info.resumenFirmado) {
    return { integridad: 'alterado', motivoIntegridad: 'El contenido del PDF cambió después de firmado.' };
  }
  if (info.algFirma !== OID.rsa && !RSA_CON_RESUMEN[info.algFirma]) {
    return { integridad: 'no_verificable', motivoIntegridad: 'Algoritmo de firma no soportado (' + info.algFirma + ').' };
  }
  try {
    const md = forge.md[nombres[1]].create();
    md.update(info.atributosDer);
    if (!leaf.publicKey.verify(md.digest().getBytes(), info.firma)) {
      return { integridad: 'alterado', motivoIntegridad: 'La firma no corresponde al certificado del firmante.' };
    }
  } catch (e) {
    return { integridad: 'alterado', motivoIntegridad: 'La firma no corresponde al certificado del firmante.' };
  }
  return { integridad: 'ok', motivoIntegridad: '', cubreTodo: c + d >= bytes.length - 2 };
}

// Verifica un bloque de firma (CMS/PKCS#7 DER): certificado contra la
// cadena del PJN e integridad del PDF.
async function verificarBloque(bloque, bytes, rangos) {
  try {
    const der = hexABinaryString(bloque.contentsHex);
    // parseAllBytes:false es necesario porque el campo /Contents suele venir
    // con relleno de ceros al final (se reserva un espacio fijo antes de
    // firmar, y la firma real casi siempre ocupa menos que eso).
    const asn1obj = forge.asn1.fromDer(der, { strict: true, parseAllBytes: false, decodeBitStrings: true });
    const p7 = forge.pkcs7.messageFromAsn1(asn1obj);
    const certs = p7.certificates || [];
    if (!certs.length) return { ok: false, integridad: 'no_verificable', motivo: 'La firma no incluye el certificado del firmante.' };

    // El firmante es el cert que NO es de la CA intermedia (o el primero si no se distingue).
    const leaf = certs.find(c => c.issuer.hash === _signingCaCert.subject.hash) || certs[0];

    let info = null;
    try { info = leerSignerInfo(asn1obj); } catch (e) { info = null; }
    const fechaFirma = info && info.fechaFirma;

    let cadenaOk = false, motivoCadena = '';
    try {
      // Vigencia a la fecha de la firma (no a la de hoy): un certificado
      // vencido después no invalida lo que firmó mientras estaba vigente.
      forge.pki.verifyCertificateChain(_caStore, [leaf, _signingCaCert],
        fechaFirma ? { validityCheckDate: fechaFirma } : undefined);
      cadenaOk = true;
    } catch (e) {
      motivoCadena = (e && e.message) || 'Cadena de confianza inválida.';
      if (/expired|not yet valid/i.test(motivoCadena)) motivoCadena = 'El certificado no estaba vigente a la fecha de la firma.';
      else motivoCadena = 'El certificado del firmante no es de la cadena del PJN.';
    }

    // El /ByteRange de esta firma deja afuera justo su /Contents.
    const rango = bloque.inicio == null ? null
      : rangos.find(r => r[1] <= bloque.inicio + 1 && r[1] >= bloque.inicio - 1 && r[2] >= bloque.fin - 1 && r[2] <= bloque.fin + 1) || null;
    const integ = await verificarIntegridad(bytes, bloque, rango, info, leaf);

    const ok = cadenaOk && integ.integridad !== 'alterado';
    return {
      ok,
      cadenaOk,
      integridad: integ.integridad,
      cubreTodo: integ.cubreTodo !== false,
      motivo: !cadenaOk ? motivoCadena : (integ.integridad === 'alterado' ? integ.motivoIntegridad : ''),
      motivoIntegridad: integ.motivoIntegridad || '',
      firmante: nombreDe(leaf.subject.attributes, 'CN') || '(sin nombre)',
      emisor: nombreDe(leaf.issuer.attributes, 'CN') || '(desconocido)',
      fechaFirma: fechaFirma ? fechaFirma.toISOString() : null,
      validoDesde: leaf.validity.notBefore,
      validoHasta: leaf.validity.notAfter,
      serial: leaf.serialNumber,
      // Solo Infocivil Ebook (el resto del archivo es el de Lex100 0.3.63):
      // CUIL/CUIT del firmante, el atributo serialNumber del sujeto (OID
      // 2.5.4.5), p. ej. «CUIL 20252485717». Sirve para saber de qué parte
      // es un escrito (colores del índice).
      cuil: ((((leaf.subject.attributes || []).find(a => a.type === '2.5.4.5') || {}).value || '')
        .match(/\d{11}/) || [''])[0],
    };
  } catch (err) {
    return { ok: false, integridad: 'no_verificable', motivo: 'No se pudo interpretar la firma (' + err.message + ').' };
  }
}

// Versión del criterio de verificación: los resultados guardados con una
// versión anterior (solo certificado, sin integridad) se vuelven a calcular.
export const VERSION_VERIFICACION = 2;

/**
 * Verifica todas las firmas embebidas de un PDF.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<{estado:'sin_firma'|'valida'|'invalida'|'no_detectable'|'error', firmas:Array, detalle:string, version:number}>}
 *   valida: certificado del PJN y PDF sin alterar (o integridad no comprobable, ver firmas[i].integridad).
 *   invalida: certificado ajeno al PJN o no vigente, o PDF alterado después de firmado.
 */
export async function verificarFirmaPDF(arrayBuffer) {
  try {
    init();
    const bytes = new Uint8Array(arrayBuffer);
    const binStr = bufferABinaryString(arrayBuffer);
    const { bloques, viaCompresion, hayIndicioSinConfirmar } = await extraerBloquesDeFirma(bytes, binStr);

    if (!bloques.length) {
      if (hayIndicioSinConfirmar) {
        return {
          estado: 'no_detectable', firmas: [], version: VERSION_VERIFICACION,
          detalle: 'El PDF parece tener una firma, pero no se pudo extraer para verificarla automáticamente (estructura no reconocida).',
        };
      }
      return { estado: 'sin_firma', firmas: [], version: VERSION_VERIFICACION, detalle: 'El PDF no tiene firma electrónica embebida.' };
    }

    const rangos = buscarRangos(binStr);
    const firmas = [];
    for (const b of bloques) firmas.push(await verificarBloque(b, bytes, rangos));
    const todasOk = firmas.every(f => f.ok);
    let detalle;
    if (!todasOk) {
      detalle = (firmas.find(f => !f.ok) || {}).motivo || 'Firma no verificada.';
    } else if (firmas.every(f => f.integridad === 'ok')) {
      detalle = 'Firma verificada: certificado de la cadena del PJN y documento sin modificar desde que se firmó.' +
        (firmas.some(f => !f.cubreTodo) ? ' Después de la firma se agregaron datos al PDF (por ejemplo, otra firma o un sello); lo firmado no cambió.' : '');
    } else {
      detalle = 'Certificado del firmante verificado contra la cadena del PJN. No se pudo comprobar que el documento no cambió después de firmado' +
        (viaCompresion ? ' (la firma está comprimida dentro del PDF).' : '.');
    }
    return { estado: todasOk ? 'valida' : 'invalida', firmas, detalle, version: VERSION_VERIFICACION };
  } catch (err) {
    return { estado: 'error', firmas: [], detalle: err.message, version: VERSION_VERIFICACION };
  }
}
