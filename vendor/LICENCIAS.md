# Bibliotecas de terceros incluidas

| Archivo | Biblioteca | Versión | Licencia |
|---|---|---|---|
| `pdf.min.js`, `pdf.worker.min.js` | PDF.js (Mozilla) | 3.11.174 | Apache-2.0 |
| `pdf-lib.min.js` | pdf-lib | 1.17.1 | MIT |
| `forge.min.js` | node-forge | (build vendorizado) | BSD-3-Clause / GPL-2.0 (a elección) |

`pdf-lib.esm.js` es un wrapper propio (ver comentario en el archivo).

Piso de compatibilidad: Chrome 109. No actualizar PDF.js a 4.x o
posterior sin probar en Chrome 109 (ver `docs/PUBLICACION.md`).

- `vendor/pdfjs/standard_fonts`: de pdfjs-dist 3.11.174 (Apache-2.0; fuentes Foxit y Liberation con sus licencias incluidas en la carpeta). Los CMaps de pdfjs-dist no se incluyen (son para chino, japonés y coreano).
