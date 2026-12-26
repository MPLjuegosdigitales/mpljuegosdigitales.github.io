/* Reseñas de Google: sección "Lo que dicen nuestros clientes", al final de la portada (justo arriba del pie). Las
 * reseñas salen de resenas.json, que cargan los socios a mano copiando cada una de Google (cómo, en el README); el bot
 * no lo toca. Se muestran TODAS las del archivo que estén completas, sin filtrar por estrellas, de la más nueva a la
 * más vieja, y con ellas se calculan el promedio y la cantidad. Sin ninguna, no se ve nada de reseñas.
 * El link de "Ver todas en Google" viene de config.json de mpl-precios (llega en catalog.json, "resenas_google"):
 * js/tienda.js avisa con el evento "mpl:catalogo". Sin link, el botón no se muestra. La web no pide reseñas: el link
 * para dejar una lo mandan los socios por WhatsApp.
 */
(function () {
  'use strict';

  var seccion = document.getElementById('resenas');
  var pista = document.getElementById('resenas-pista');
  if (!seccion || !pista) return;

  var ICONO_GOOGLE = '<svg class="icono-google" viewBox="0 0 24 24" role="img" aria-label="Reseña de Google"><path d="M12.48 10.92v3.28h7.84c-.24 1.84-.85 3.19-1.79 4.13-1.15 1.15-2.93 2.4-6.05 2.4-4.83 0-8.6-3.89-8.6-8.72s3.77-8.72 8.6-8.72c2.6 0 4.51 1.03 5.91 2.35l2.31-2.31C18.75 1.44 16.13 0 12.48 0 5.87 0 .31 5.39.31 12s5.56 12 12.17 12c3.57 0 6.27-1.17 8.37-3.36 2.16-2.16 2.84-5.21 2.84-7.67 0-.76-.05-1.47-.17-2.05H12.48Z"/></svg>';

  function escapar(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // "28/11/2026" → {fecha: Date, texto: "28/11/2026"}; null si no es una fecha real.
  function leerFecha(s) {
    var m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(String(s || ''));
    if (!m) return null;
    var d = +m[1], mes = +m[2], a = +m[3], f = new Date(a, mes - 1, d);
    if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
    return { fecha: f, texto: (d < 10 ? '0' : '') + d + '/' + (mes < 10 ? '0' : '') + mes + '/' + a };
  }

  // El link de la reseña tiene que ser de Google Maps (es la prueba de que la reseña existe en Google):
  // https://maps.app.goo.gl/…, https://goo.gl/maps/…, https://www.google.com/maps/… (o .com.ar) o https://maps.google.com/…
  function linkDeMaps(s) {
    var u;
    try { u = new URL(String(s || '').trim()); } catch (e) { return false; }
    if (u.protocol !== 'https:') return false;
    var host = u.hostname.toLowerCase(), ruta = u.pathname;
    if (host === 'maps.app.goo.gl') return ruta.length > 1;
    if (host === 'goo.gl') return /^\/maps\/./.test(ruta);
    if (host === 'maps.google.com' || host === 'maps.google.com.ar') return true;
    if (/^(www\.)?google\.com(\.ar)?$/.test(host)) return /^\/maps(\/|$)/.test(ruta);
    return false;
  }

  // Una reseña del archivo, revisada. Si le falta el nombre, las estrellas (1 a 5), la fecha o el link de Google Maps,
  // no se muestra ni se cuenta: se avisa en la consola del navegador para encontrarla.
  function revisar(r, i) {
    var nombre = r && typeof r.nombre === 'string' ? r.nombre.trim() : '';
    var estrellas = r ? Number(r.estrellas) : NaN;
    var fecha = r && leerFecha(r.fecha);
    if (!nombre || !(estrellas >= 1 && estrellas <= 5 && Math.round(estrellas) === estrellas) || !fecha || !linkDeMaps(r.link)) {
      if (window.console) console.warn('resenas.json: la reseña n.º ' + (i + 1) + ' tiene un error (nombre, estrellas de 1 a 5, fecha dd/mm/aaaa o link de Google Maps) y no se muestra.', r);
      return null;
    }
    return {
      nombre: nombre, estrellas: estrellas, fecha: fecha.fecha, fechaTexto: fecha.texto, orden: i,
      texto: typeof r.texto === 'string' ? r.texto.trim() : ''
    };
  }

  function estrellasHtml(n) {
    var s = '';
    for (var i = 1; i <= 5; i++) s += '<span' + (i <= n ? '' : ' class="vacia"') + '>★</span>';
    return '<span class="estrellas" role="img" aria-label="' + n + ' de 5 estrellas">' + s + '</span>';
  }

  // 4,9 (con coma, un decimal)
  function promedio(lista) {
    var suma = lista.reduce(function (t, r) { return t + r.estrellas; }, 0);
    return (Math.round(suma / lista.length * 10) / 10).toFixed(1).replace('.', ',');
  }

  function pintar(lista) {
    // De la más nueva a la más vieja; el mismo día, primero la que está más abajo en el archivo (la última cargada).
    lista.sort(function (a, b) { return b.fecha - a.fecha || b.orden - a.orden; });
    var resumen = promedio(lista) + ' · ' + lista.length + (lista.length === 1 ? ' reseña' : ' reseñas') + ' en Google';
    document.getElementById('resenas-resumen').innerHTML = '<span aria-hidden="true">★</span> ' + resumen;
    var enMenu = document.getElementById('menu-resenas');      // el renglón chico de "Reseñas" en el menú ☰
    if (enMenu) enMenu.textContent = '★ ' + resumen;
    pista.innerHTML = lista.map(function (r, i) {
      return '<li class="resena">' +
        '<div class="resena-cabeza">' + estrellasHtml(r.estrellas) + ICONO_GOOGLE + '</div>' +
        (r.texto ? '<p class="resena-texto" id="resena-texto-' + i + '">' + escapar(r.texto) + '</p>' +
          '<button class="resena-mas" type="button" aria-expanded="false" aria-controls="resena-texto-' + i + '" hidden>Ver más</button>' : '') +
        '<p class="resena-firma"><strong>' + escapar(r.nombre) + '</strong><span>' + r.fechaTexto + '</span></p>' +
      '</li>';
    }).join('');
    seccion.hidden = false;
    medir();
    flechas();
  }

  // "Ver más" solo en los textos que no entran en 4 líneas
  function medir() {
    Array.prototype.forEach.call(pista.querySelectorAll('.resena'), function (li) {
      var texto = li.querySelector('.resena-texto'), boton = li.querySelector('.resena-mas');
      if (!texto || li.classList.contains('abierta')) return;
      boton.hidden = texto.scrollHeight <= texto.clientHeight + 1;
    });
  }

  pista.addEventListener('click', function (e) {
    var boton = e.target.closest('.resena-mas');
    if (!boton) return;
    var li = boton.closest('.resena'), abierta = li.classList.toggle('abierta');
    boton.textContent = abierta ? 'Ver menos' : 'Ver más';
    boton.setAttribute('aria-expanded', abierta ? 'true' : 'false');
  });

  // Con mouse no se puede deslizar: flechas (las mismas que las fotos de la ficha)
  var anterior = seccion.querySelector('.resenas-flecha.anterior'), siguiente = seccion.querySelector('.resenas-flecha.siguiente');
  function flechas() {
    var max = pista.scrollWidth - pista.clientWidth;
    anterior.disabled = pista.scrollLeft <= 2;
    siguiente.disabled = pista.scrollLeft >= max - 2;
  }
  function mover(sentido) {
    var tarjeta = pista.querySelector('.resena');
    var paso = tarjeta ? tarjeta.getBoundingClientRect().width + 12 : pista.clientWidth;
    pista.scrollBy({ left: sentido * paso, behavior: 'smooth' });
  }
  anterior.addEventListener('click', function () { mover(-1); });
  siguiente.addEventListener('click', function () { mover(1); });
  pista.addEventListener('scroll', flechas, { passive: true });

  var espera;
  window.addEventListener('resize', function () {
    clearTimeout(espera);
    espera = setTimeout(function () { if (!seccion.hidden) { medir(); flechas(); } }, 150);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!seccion.hidden) medir(); });

  fetch('/resenas.json', { cache: 'no-cache' })
    .then(function (r) { return r.ok ? r.json() : []; })
    .catch(function () { return []; })
    .then(function (datos) {
      var lista = (Array.isArray(datos) ? datos : (datos && datos.resenas) || []).map(revisar).filter(Boolean);
      if (lista.length) pintar(lista);
    });

  // "Ver todas en Google" (config.json de mpl-precios → catalog.json). Solo https; sin link, el botón no se ve.
  document.addEventListener('mpl:catalogo', function (e) {
    var link = ((e.detail || {}).resenas_google || {}).ver_todas, ok = typeof link === 'string' && /^https:\/\//.test(link);
    var a = document.getElementById('resenas-ver-todas');
    a.hidden = !ok;
    if (ok) a.href = link;
    document.getElementById('resenas-botones').hidden = !ok;
  });
})();
