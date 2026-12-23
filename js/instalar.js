/* Guías de instalación (instalar.html): pestañas PS5 / PS4 / PS3. /instalar#ps5, /instalar#ps4 y /instalar#ps3 abren
 * esa consola; sin # (o con otro), PS5. Al cambiar de pestaña se pausa el video de la otra. El de PS3 es de YouTube, no
 * un archivo de guias/: se ve la miniatura, el reproductor (iframe) se carga recién al tocarla y al salir de la
 * pestaña se saca y vuelve la miniatura, así no sigue sonando. El botón WhatsApp abre el menú de Mateo y Luca
 * (js/contacto.js) con un mensaje que dice en qué consola se trabó. El horario de "¿Te trabaste?" sale de catalog.json
 * (horarios_atencion, de config.json de mpl-precios), igual que el del pie.
 */
(function () {
  'use strict';

  var pestanas = document.querySelectorAll('[data-guia]');
  var consolas = Array.prototype.map.call(pestanas, function (b) { return b.getAttribute('data-guia'); });
  var actual = 'ps5';

  // Video de YouTube: el botón con la miniatura se cambia por el reproductor, y cerrar() lo vuelve a poner.
  document.querySelectorAll('[data-youtube]').forEach(function (caja) {
    var boton = caja.querySelector('button');
    boton.addEventListener('click', function () {
      var iframe = document.createElement('iframe');
      iframe.title = caja.getAttribute('data-titulo');
      iframe.allowFullscreen = true;
      iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin'; // sin esto YouTube puede dar error
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + caja.getAttribute('data-youtube') +
        '?autoplay=1&rel=0&playsinline=1';
      caja.replaceChild(iframe, boton);
      iframe.focus();
    });
    caja.cerrar = function () {
      var iframe = caja.querySelector('iframe');
      if (iframe) caja.replaceChild(boton, iframe);
    };
  });

  function frenarVideo(panel) {
    var video = panel.querySelector('video');
    if (video) video.pause();
    var youtube = panel.querySelector('[data-youtube]');
    if (youtube) youtube.cerrar();
  }

  function mostrar(c, conHash) {
    actual = consolas.indexOf(c) >= 0 ? c : 'ps5';
    pestanas.forEach(function (b) {
      var si = b.getAttribute('data-guia') === actual;
      b.setAttribute('aria-selected', si ? 'true' : 'false');
      b.setAttribute('aria-pressed', si ? 'true' : 'false');
      b.tabIndex = si ? 0 : -1;
      var panel = document.getElementById('panel-' + b.getAttribute('data-guia'));
      panel.hidden = !si;
      if (!si) frenarVideo(panel);
    });
    if (conHash && history.replaceState) history.replaceState(null, '', '#' + actual);
  }

  function desdeHash() { mostrar(location.hash.slice(1).toLowerCase(), false); }

  pestanas.forEach(function (b) {
    b.addEventListener('click', function () { mostrar(b.getAttribute('data-guia'), true); });
    // Flechas del teclado: recorren las pestañas en orden y dan la vuelta
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var paso = e.key === 'ArrowRight' ? 1 : -1;
      var otra = consolas[(consolas.indexOf(actual) + paso + consolas.length) % consolas.length];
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
