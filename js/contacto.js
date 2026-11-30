/* Menú de WhatsApp de Mateo y Luca ("¿Con quién querés hablar?"): la hoja #hoja con las figuras. Lo usan la tienda
 * (js/tienda.js) y la guía de instalación (instalar.html): los números están solo acá.
 * MPLContacto.abrir(mensaje, detalle, alElegir) abre la hoja; el mensaje llega con el saludo a quien se eligió
 * ("¡Hola Mateo! ..." o "¡Hola Luca! ..."). Al elegir, se ilumina su figura y ~400 ms después se abre WhatsApp (con
 * "reducir movimiento", al instante). Si el navegador bloquea la pestaña nueva, va en la misma.
 */
(function () {
  'use strict';

  var CONTACTOS = {
    mateo: { nombre: 'Mateo', numero: '5493482664743' },
    luca: { nombre: 'Luca', numero: '5493482209654' }
  };

  var $ = function (id) { return document.getElementById(id); };
  var hoja = $('hoja'), figuras = $('figuras');
  var reducirMovimiento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var alElegirContacto = null;

  function soltarEleccion() {
    figuras.classList.remove('eligiendo');
    figuras.querySelectorAll('.elegido').forEach(function (f) { f.classList.remove('elegido'); });
    delete hoja.dataset.eligiendo;
  }

  function abrir(mensaje, detalle, alElegir) {
    soltarEleccion();
    alElegirContacto = alElegir || null;
    $('hoja-juego').textContent = detalle;
    Object.keys(CONTACTOS).forEach(function (clave) {
      var texto = '¡Hola ' + CONTACTOS[clave].nombre + '! ' + mensaje;
      $('contacto-' + clave).href = 'https://wa.me/' + CONTACTOS[clave].numero + '?text=' + encodeURIComponent(texto);
    });
    if (typeof hoja.showModal === 'function') hoja.showModal();
    else hoja.setAttribute('open', '');
  }

  // Tocar fuera de la hoja la cierra.
  hoja.addEventListener('click', function (e) {
    if (e.target === hoja) return hoja.close();
    var contacto = e.target.closest('.contacto');
    if (!contacto) return;
    e.preventDefault();
    if (hoja.dataset.eligiendo) return;
    hoja.dataset.eligiendo = '1';
    var destino = contacto.href;
    var irAWhatsApp = function () {
      var ventana = window.open(destino, '_blank');
      if (ventana) ventana.opener = null; else location.href = destino;
      if (alElegirContacto) alElegirContacto();
      hoja.close();
    };
    if (reducirMovimiento.matches) return irAWhatsApp();
    figuras.classList.add('eligiendo');
    $('figura-' + contacto.dataset.contacto).classList.add('elegido');
    setTimeout(irAWhatsApp, 400);
  });
  hoja.addEventListener('close', soltarEleccion);

  // Las figuras se bajan después de que cargó la página, así aparecen al instante al abrir el menú.
  function precargarFiguras() {
    figuras.querySelectorAll('img[data-src]').forEach(function (img) { img.src = img.dataset.src; });
  }
  if (document.readyState === 'complete') precargarFiguras();
  else window.addEventListener('load', precargarFiguras);

  window.MPLContacto = { CONTACTOS: CONTACTOS, abrir: abrir };
})();
