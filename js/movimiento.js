/* Movimiento de la tienda: nada de esto hace falta para comprar. Si algo no está en el navegador, simplemente no se
 * mueve. Con "reducir movimiento" del celular no se activa nada. Los tiempos y las formas están en css/tienda.css
 * ("Movimiento"); acá, solo cuándo pasa cada cosa:
 *   - las tarjetas aparecen de a una a medida que se baja;
 *   - la tapa que se toca viaja hasta la página del juego (y vuelve a su lugar en la lista);
 *   - al agregar un juego, su tapa vuela hasta "Tu pedido";
 *   - el filtro elegido se desliza; el precio cambia con un paso al elegir PS4 o PS5;
 *   - con mouse, la tapa de la página del juego se inclina hacia donde se apunta.
 */
(function () {
  'use strict';

  var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var grilla = document.getElementById('grilla');

  // ---------- El filtro elegido se desliza (también sin animación: es la marca del botón) ----------
  var filtros = document.querySelector('.barra .consolas');
  if (filtros && 'MutationObserver' in window) {
    var marca = document.createElement('span');
    marca.className = 'consolas-marca';
    marca.setAttribute('aria-hidden', 'true');
    var mover = function () {
      var b = filtros.querySelector('button[aria-pressed="true"]:not([hidden])');
      var va = !!b && b.offsetWidth > 0 && !b.classList.contains('boton-ofertas');
      marca.style.opacity = va ? 1 : 0;
      if (!va) return;
      marca.style.width = b.offsetWidth + 'px';
      marca.style.height = b.offsetHeight + 'px';
      marca.style.transform = 'translate(' + b.offsetLeft + 'px,' + b.offsetTop + 'px)';
      // Si quedó cortado en el borde de la fila, se acomoda a la vista.
      var fin = b.offsetLeft + b.offsetWidth;
      if (b.offsetLeft < filtros.scrollLeft || fin > filtros.scrollLeft + filtros.clientWidth) {
        filtros.scrollTo({ left: Math.max(0, b.offsetLeft - 40), behavior: quieto ? 'auto' : 'smooth' });
      }
    };
    filtros.insertBefore(marca, filtros.firstChild);
    filtros.classList.add('con-marca');
    new MutationObserver(mover).observe(filtros, { attributes: true, subtree: true, attributeFilter: ['aria-pressed', 'hidden', 'class'] });
    window.addEventListener('resize', mover);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mover);
    mover();
  }

  if (quieto) return;

  // ---------- Aparecer al bajar ----------
  if ('IntersectionObserver' in window && 'MutationObserver' in window) {
    var ojo = new IntersectionObserver(function (vistos) {
      var puesto = 0;
      vistos.forEach(function (v) {
        if (!v.isIntersecting) return;
        ojo.unobserve(v.target);
        v.target.style.setProperty('--puesto', Math.min(puesto++, 7));
        v.target.classList.remove('por-entrar');
        v.target.classList.add('entrando');
      });
    }, { rootMargin: '0px 0px -4% 0px' });
    var esperar = function (el) { el.classList.add('por-entrar'); ojo.observe(el); };
    document.addEventListener('animationend', function (e) {
      if (e.animationName === 'aparecer' && e.target.classList.contains('entrando')) e.target.classList.remove('entrando');
    });
    if (grilla) {
      // Al volver de un juego, la lista está como se la dejó: nada vuelve a aparecer.
      var volvio = false;
      document.addEventListener('mpl:volvio', function () {
        volvio = true;
        grilla.querySelectorAll('.por-entrar').forEach(function (el) { ojo.unobserve(el); el.classList.remove('por-entrar'); });
        setTimeout(function () { volvio = false; }, 0);
      });
      new MutationObserver(function (cambios) {
        if (volvio) return;
        cambios.forEach(function (c) {
          c.addedNodes.forEach(function (li) {
            if (li.nodeType === 1 && li.classList.contains('juego') && !li.classList.contains('cargando')) esperar(li);
          });
        });
      }).observe(grilla, { childList: true });
    }
    // Las secciones de las otras páginas: solo las que todavía no se ven.
    document.querySelectorAll('[data-entra]').forEach(function (s) {
      if (s.getBoundingClientRect().top > window.innerHeight * .9) esperar(s);
    });
  }

  // ---------- La tapa viaja entre la lista y la página del juego ----------
  // El navegador anima solo lo que se llama igual en las dos páginas ("tapa"): acá se le pone ese nombre a la tapa que
  // se tocó y, al volver, a la que corresponde al juego que se dejó.
  var tocada = null, propia = document.getElementById('pj-tapa');
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="/juegos/"]');
    var caja = a && a.closest('.juego, .mini, .destacado');
    tocada = caja ? caja.querySelector('.tapa img, .mini-tapa img, .destacado-tapa') : null;
  }, true);
  function rutaDe(url) { try { return new URL(url).pathname; } catch (e) { return ''; } }
  function tapaDe(ruta) {
    if (!/^\/juegos\/[^/]+\/$/.test(ruta)) return null;
    var enlaces = document.querySelectorAll('.tapa[href^="' + ruta + '"], .mini a[href^="' + ruta + '"], .destacado-enlace[href^="' + ruta + '"]');
    for (var i = 0; i < enlaces.length; i++) {
      var r = enlaces[i].getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < window.innerHeight) return enlaces[i].querySelector('img');
    }
    return null;
  }
  function nombrar(img, transicion) {
    if (!img || img === propia) return;
    if (propia) propia.style.viewTransitionName = 'none';
    img.style.viewTransitionName = 'tapa';
    var soltar = function () { img.style.viewTransitionName = ''; if (propia) propia.style.viewTransitionName = ''; };
    transicion.finished.then(soltar, soltar);
  }
  // Si el navegador la cancela (la página tardó, se tocó otra cosa), cambia sin animación y listo.
  function sinQuejas(t) { if (t) [t.ready, t.finished, t.updateCallbackDone].forEach(function (x) { if (x) x.catch(function () {}); }); }
  window.addEventListener('pageswap', function (e) {
    sinQuejas(e.viewTransition);
    if (!e.viewTransition || !e.activation || !e.activation.entry) return;
    var ruta = rutaDe(e.activation.entry.url);
    nombrar(tocada && document.contains(tocada) ? tocada : tapaDe(ruta), e.viewTransition);
    tocada = null;
  });
  window.addEventListener('pagereveal', function (e) {
    sinQuejas(e.viewTransition);
    var desde = window.navigation && navigation.activation && navigation.activation.from;
    if (e.viewTransition && desde && !propia) nombrar(tapaDe(rutaDe(desde.url)), e.viewTransition);
  });

  // ---------- Al agregar al pedido, la tapa vuela hasta la barra ----------
  document.addEventListener('mpl:agregado', function (e) {
    var barra = document.getElementById('pedido-abrir'), boton = e.detail && e.detail.boton;
    if (!barra || !boton) return;
    var latir = function () {
      barra.classList.remove('late');
      void barra.offsetWidth;          // así vuelve a empezar aunque se agreguen dos seguidos
      barra.classList.add('late');
    };
    var caja = boton.closest('.juego, .pj, .destacado'), tapa = caja && caja.querySelector('.tapa img, .pj-tapa, .destacado-tapa');
    var r = tapa && tapa.getBoundingClientRect(), d = barra.getBoundingClientRect();
    if (!r || !r.width || !tapa.animate || r.bottom < 0 || r.top > window.innerHeight) return latir();
    var copia = document.createElement('img');
    copia.src = tapa.currentSrc || tapa.src;
    copia.alt = '';
    copia.className = 'volando';
    copia.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    document.body.appendChild(copia);
    var x = d.left + 46 - (r.left + r.width / 2), y = d.top + d.height / 2 - (r.top + r.height / 2), chica = 34 / r.width;
    var vuelo = copia.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate(' + x * .45 + 'px,' + (y * .3 - 50) + 'px) scale(' + (chica + .35) + ') rotate(-6deg)', opacity: 1, offset: .45 },
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + chica + ') rotate(0deg)', opacity: .5 }
    ], { duration: 620, easing: 'cubic-bezier(.4, .1, .3, 1)' });
    vuelo.onfinish = vuelo.oncancel = function () { copia.remove(); latir(); };
  });

  // ---------- Página de un juego: el precio cambia con un paso ----------
  var compra = document.getElementById('pj-compra');
  document.addEventListener('click', function (e) {
    if (!compra || !e.target.closest('[data-pj-consola]')) return;
    compra.classList.remove('cambia');
    void compra.offsetWidth;
    compra.classList.add('cambia');
    if (propia && propia.animate) propia.animate([{ opacity: .35, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' });
  });

  // ---------- Con mouse, la tapa se inclina ----------
  if (propia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var marco = propia.parentNode;
    marco.addEventListener('pointermove', function (e) {
      var r = marco.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      propia.style.transform = 'rotateY(' + (x * 12).toFixed(2) + 'deg) rotateX(' + (-y * 10).toFixed(2) + 'deg) scale(1.02)';
    });
    marco.addEventListener('pointerleave', function () { propia.style.transform = ''; });
  }
})();
