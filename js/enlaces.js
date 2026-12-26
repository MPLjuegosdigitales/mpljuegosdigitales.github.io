/* La dirección de cada juego: /juegos/<nombre>/ (una sola página para PS4 y PS5; #ps4 o #ps5 abre esa consola).
 * La arma herramientas/armar.py con esta misma regla: si cambia acá, cambia allá (y al revés).
 */
(function (raiz) {
  'use strict';

  // "Marvel's Spider-Man 2" → "marvels-spider-man-2"
  function slug(nombre) {
    return String(nombre || '').toLowerCase()
      .replace(/['’‘´`]/g, '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function ruta(nombre, consola) {
    return '/juegos/' + slug(nombre) + '/' + (/^PS[45]$/.test(consola || '') ? '#' + consola.toLowerCase() : '');
  }

  var api = { slug: slug, ruta: ruta };
  raiz.MPLEnlaces = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
