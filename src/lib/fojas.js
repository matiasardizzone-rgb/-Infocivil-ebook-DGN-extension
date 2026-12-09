// fojas.js — Texto de las fojas de una actuación de LEX100.
// La columna «A fojas» llega como «94/94» o «91/93» (desde/hasta):
// se muestra «fs. 94» si es una sola foja y «fs. 91/93» si son varias.
export function textoFojas(f) {
  const m = String(f || '').match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/);
  if (m) return 'fs. ' + (m[1] === m[2] ? m[1] : m[1] + '/' + m[2]);
  return f ? 'fs. ' + String(f).trim() : '';
}
