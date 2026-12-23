/* Guías de instalación (instalar.html): pestañas PS5 / PS4. /instalar#ps5 y /instalar#ps4 abren esa consola; sin #
 * (o con otro), PS5. Al cambiar de pestaña se pausa el video de la otra. El botón WhatsApp abre el menú de Mateo y
 * Luca (js/contacto.js) con un mensaje que dice en qué consola se trabó. El horario de "¿Te trabaste?" sale de
 * catalog.json (horarios_atencion, de config.json de mpl-precios), igual que el del pie.
 */
(function () {
  'use strict';

  var pestanas = document.querySelectorAll('[data-guia]');
  var actual = 'ps5';

  function mostrar(c, conHash) {
    actual = c === 'ps4' ? 'ps4' : 'ps5';
    pestanas.forEach(function (b) {
      var si = b.getAttribute('data-guia') === actual;
      b.setAttribute('aria-selected', si ? 'true' : 'false');
      b.setAttribute('aria-pressed', si ? 'true' : 'false');
      b.tabIndex = si ? 0 : -1;
      var panel = document.getElementById('panel-' + b.getAttribute('data-guia'));
      panel.hidden = !si;
      if (!si) panel.querySelector('video').pause();
    });
    if (conHash && history.replaceState) history.replaceState(null, '', '#' + actual);
  }

  function desdeHash() { mostrar(location.hash.slice(1).toLowerCase(), false); }

  pestanas.forEach(function (b) {
    b.addEventListener('click', function () { mostrar(b.getAttribute('data-guia'), true); });
    // Flechas del teclado entre las pestañas
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var otra = actual === 'ps5' ? 'ps4' : 'ps5';
      mostrar(otra, true);
      document.getElementById('pestana-' + otra).focus();
    });
  });
  window.addEventListener('hashchange', desdeHash);
  desdeHash();

  // Horario de atención: el mismo del pie de la tienda (config.json de mpl-precios → catalog.json). Se baja cuando ya
  // cargó la página, así no la frena; sin dato, la frase no se muestra.
  function cargarHorario() {
    fetch('catalog.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (c) {
        var h = c && typeof c.horarios_atencion === 'string' ? c.horarios_atencion.trim() : '';
        if (!h) return;
        var span = document.getElementById('instalar-horario');
        span.textContent = h + ' ';
        span.hidden = false;
      })
      .catch(function () {});
  }
  if (document.readyState === 'complete') cargarHorario();
  else window.addEventListener('load', cargarHorario);

  document.querySelectorAll('[data-consultar]').forEach(function (b) {
    b.addEventListener('click', function () {
      window.MPLContacto.abrir('Me trabé instalando el juego en mi ' + actual.toUpperCase() + '. ¿Me ayudan?',
        'Elegí con quién seguir por WhatsApp.');
    });
  });
})();
