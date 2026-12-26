/* Tienda: carga catalog.json, arma la grilla, busca, filtra, ordena y abre WhatsApp con el pedido escrito.
 * Sin librerías. El catálogo lo publica el bot de mpl-precios todos los días: no editarlo a mano.
 *
 * La usan la portada y las páginas que arma herramientas/armar.py, que dicen cuál son en <body data-pagina>:
 *   "juego"  la página de un juego (/juegos/gta-5-grand-theft-auto-v/; el juego, en data-juego)
 *   "lista"  /juegos/, /ps5/ y /ps4/
 *   "psplus" /ps-plus/
 * Esas páginas ya traen todo escrito; acá solo se ponen al día los precios y funcionan los botones y el pedido.
 */
(function () {
  'use strict';

  var POR_TANDA = 24;
  // Menú de WhatsApp de Mateo y Luca: js/contacto.js (los números están solo ahí).
  var CONTACTOS = window.MPLContacto.CONTACTOS, abrirHoja = window.MPLContacto.abrir;
  var ICONO_WA = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3a.5.5 0 0 0 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z"/></svg>';

  var ICONO_FLECHA = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9.3 5.3 7.9 6.7l5.3 5.3-5.3 5.3 1.4 1.4 6.7-6.7z"/></svg>';

  var cuerpo = document.body, pagina = cuerpo.getAttribute('data-pagina') || 'portada', enPortada = pagina === 'portada';
  // Lo que solo está en la portada (la grilla, los filtros) en las otras páginas es este elemento suelto: no se ve ni
  // hace nada.
  var nada = document.createElement('div');
  var $ = function (id) { return document.getElementById(id) || nada; };
  var grilla = $('grilla'), conteo = $('conteo'), cargarMas = $('cargar-mas');
  var sinResultados = $('sin-resultados'), errorCaja = $('error');
  var busqueda = $('busqueda'), limpiar = document.querySelector('.limpiar') || nada, orden = $('orden');
  var botonesConsola = document.querySelectorAll('[data-consola]');

  var todos = [], juegos = [], buscador = null, lista = [], mostrados = 0, sinonimos = {}, sagas = {}, generos = {};
  // consola: 'populares' (al abrir), '' (todos), 'PS5' o 'PS4'. orden: 'auto' depende de lo que se mira
  // (buscando: más parecidos; en Populares: el orden de populares; si no: A a Z), o el que eligió la persona.
  // genero: '' (todos) o uno de generos.json; se combina con Todos, PS4, PS5, Ofertas y la búsqueda.
  var estado = { texto: '', consola: 'populares', orden: 'auto', genero: '' };
  var NOMBRE_AUTO = { parecido: 'Más parecidos', popular: 'Más populares', nombre: 'A a Z', descuento: 'Mayor descuento' };

  var formato = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  function pesos(n) { return '$' + formato.format(n); }

  // Cuotas: solo si catalog.json trae "mostrar_cuotas": true (lo decide config.json de mpl-precios).
  // Por ahora no se trabaja con tarjeta: sin el dato, o con false, se muestra solo efectivo o transferencia.
  var conCuotas = false;
  function rotuloPago() { return conCuotas ? 'Contado / transferencia' : 'Efectivo o transferencia'; }
  function lineaCuotas(j) {
    return conCuotas && j.cuota ? '<span class="cuotas">3 cuotas sin interés de <b>' + pesos(j.cuota) + '</b></span>' : '';
  }
  // ---------- Ofertas ----------
  // catalog.json trae en cada juego en oferta una lista "ofertas": [{promo, contado, anterior, hasta}]. Acá se
  // elige, en el momento, la vigente más barata ("hasta" ya viene con el margen de seguridad y la hora de
  // Argentina). Cuando vencen todas, el juego vuelve a su precio normal ("contado") sin esperar al robot; los
  // que existen solo por la oferta ("solo_oferta") desaparecen.
  var PROMO_DEFECTO = 'Ofertas semanales', relojOfertas = null;
  // Tema de cada promoción (promos.json: {"Especial Navidad": {"tema": "navidad"}}). Con tema, la etiqueta, el
  // botón y el encabezado de la sección se visten con sus colores (css: .tema-navidad). Sin ofertas vigentes de
  // esa promoción no se ve nada: el tema se va solo cuando vencen.
  var promos = {};
  function temaDe(promo) {
    var p = promos[promo || PROMO_DEFECTO];
    return p && typeof p.tema === 'string' && /^[a-z]+$/.test(p.tema) ? p.tema : '';
  }
  // El tema que comparten todos los juegos de la lista (con promociones mezcladas de distinto tema, ninguno).
  function temaComun(lista) {
    var tema = null;
    for (var i = 0; i < lista.length; i++) {
      if (!lista[i]._o) continue;
      var t = temaDe(lista[i]._o.promo);
      if (tema === null) tema = t;
      else if (tema !== t) return '';
    }
    return tema || '';
  }

  // "luego": {desde, contado}: el precio normal cambia solo ese minuto (hora de Argentina), sin esperar al robot. El
  // tachado de sus ofertas, que es el precio normal, cambia con él. Devuelve cuándo cambia, si todavía falta.
  function aplicarLuego(j, t) {
    if (!j.luego || !(j.luego.contado > 0)) return Infinity;
    var desde = Date.parse(j.luego.desde);
    if (!(desde < t)) return desde || Infinity;
    var antes = j.contado;
    ['contado', 'cuota', 'tarjeta'].forEach(function (c) { if (j.luego[c]) j[c] = j.luego[c]; });
    (j.ofertas || []).forEach(function (o) { if (o.anterior === antes) o.anterior = j.contado; });
    delete j.luego;
    return Infinity;
  }

  // Juegos y planes sin entrega inmediata ("demora": true). Cuánto, en "demora_sin_stock" de catalog.json. Con el precio
  // de una oferta o de una copia nuestra no va, y en una preventa tampoco (ya dice cuándo sale).
  var demoraLarga = '';
  // "precio_normal": la etiqueta de la promo en un juego que hoy sale menos que su oferta. Es el precio normal: puede demorar.
  function conOferta(j) { return !!j._o && !j._o.precio_normal; }
  function tieneDemora(j) { return !!j.demora && !conOferta(j) && !preventaDe(j); }
  // "Necesita casco VR" (etiqueta que pone el bot): se aclara en la ficha y en el WhatsApp.
  var CASCO = 'Necesita casco VR';
  function pideCasco(j) { return (j.etiquetas || []).indexOf(CASCO) >= 0; }
  function avisoDemora(que) { return 'La entrega de este ' + que + ' demora más' + (demoraLarga ? ': puede tardar ' + demoraLarga : '') + '.'; }
  function mensajeDemora() { return ' Ya vi que la entrega demora más' + (demoraLarga ? ' (' + demoraLarga + ')' : '') + '.'; }

  function refrescarOfertas() {
    var t = Date.now(), proxima = Infinity;
    todos.forEach(function (j) {
      j._o = null;
      proxima = Math.min(proxima, aplicarLuego(j, t));
      (j.ofertas || []).forEach(function (o) {
        var fin = Date.parse(o.hasta);
        if (!(fin >= t) || !(o.contado > 0)) return;          // vencida o con datos rotos: no se usa
        // La más barata; si dos empatan en precio, la que dura más (el precio sigue igual hasta esa fecha).
        if (!j._o || o.contado < j._o.contado || (o.contado === j._o.contado && fin > Date.parse(j._o.hasta))) j._o = o;
        proxima = Math.min(proxima, fin);
      });
      // El día que sale una preventa también hay que volver a pintar (deja de ser reserva).
      var pre = preventaDe(j);
      if (pre && pre.salida > t) proxima = Math.min(proxima, pre.salida - 1);
      j._precio = j._o ? j._o.contado : j.contado;
    });
    juegos = todos.filter(function (j) { return !j.solo_oferta || j._o; });
    buscador = window.crearBuscador(juegos, sinonimos, sagas, generos);
    // Para el pedido de varios juegos: cada juego por su identificador (nombre, consola y si es la Versión PS4).
    porId = {};
    juegos.forEach(function (j) { var k = idJuego(j); if (!porId[k]) porId[k] = j; });
    clearTimeout(relojOfertas);
    // Si la página queda abierta, a la hora de vencer se vuelve a pintar sola.
    if (proxima < Infinity && proxima - t < 864e5) {
      relojOfertas = setTimeout(function () {
        refrescarOfertas();
        if (estado.consola === 'ofertas' && !hayOfertas()) elegirConsola(juegos.some(function (j) { return j.popular; }) ? 'populares' : '');
        pintar(true);
        pintarPagina();
        if (destacadoCfg !== undefined) pintarDestacado(destacadoCfg);
        sincronizarPedido(false);          // el total de "Tu pedido" y el aviso de que terminó la oferta
      }, proxima - t + 1000);
    }
    pintarBotonOfertas();
  }

  function hayOfertas() { return juegos.some(function (j) { return j._o; }); }
  function pago(j) { return j._o || j; }
  function descuento(o) { return o.anterior > o.contado ? Math.round((1 - o.contado / o.anterior) * 100) : 0; }
  function diaMes(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
  function nombrePromos() { return nombrePromosDe(juegos); }

  // El botón de la sección va en la fila de filtros (lo arma index.html, para moverlo fácil). Sin ofertas
  // vigentes no aparece.
  var botonOfertas = document.querySelector('[data-consola="ofertas"]');
  function pintarBotonOfertas() {
    if (!botonOfertas) return;
    var hay = hayOfertas();
    botonOfertas.hidden = !hay;
    botonOfertas.textContent = hay ? nombrePromos() : '';
    botonOfertas.parentNode.classList.toggle('con-ofertas', hay);
    var tema = hay ? temaComun(juegos) : '';
    botonOfertas.className = 'boton-ofertas' + (tema ? ' tema-' + tema : '');
  }

  function etiquetaOferta(o) {
    var d = descuento(o);
    var tema = temaDe(o.promo);
    return '<span class="etiqueta oferta' + (tema ? ' tema-' + tema : '') + '">' + escapar(o.promo || PROMO_DEFECTO) +
      (d ? ' −' + d + '%' : '') + '</span>';
  }

  // El cartel de precio: con oferta, el precio anterior tachado, el nuevo y hasta cuándo vale.
  function cartelPrecio(j) {
    var o = j._o;
    if (!o) {
      return '<span class="rotulo">' + rotuloPago() + '</span>' +
        '<span class="contado">' + pesos(j.contado) + '</span>' + lineaCuotas(j);
    }
    return '<span class="rotulo">' + rotuloPago() + '</span>' +
      (descuento(o) ? '<s class="anterior"><span class="oculto">Antes </span>' + pesos(o.anterior) + '</s>' : '') +
      '<span class="contado">' + pesos(o.contado) + '</span>' + lineaCuotas(o) +
      '<span class="vence">Válido hasta el ' + diaMes(o.hasta) + '</span>';
  }

  // Arriba de la sección: si todas las ofertas que se ven vencen el mismo día, esa fecha (ya con el margen); con
  // dos fechas, las dos; si no, que cada tarjeta dice la suya ("Válido hasta el …" en el cartel de precio). Con una
  // promoción con tema (promos.json), además su nombre como título.
  function avisoOfertas(visibles) {
    var dias = [], fines = [];
    visibles.forEach(function (j) {
      if (j._o && dias.indexOf(diaMes(j._o.hasta)) < 0) { dias.push(diaMes(j._o.hasta)); fines.push(j._o.hasta); }
    });
    dias = fines.sort().map(diaMes);
    var texto = dias.length === 1 ? 'Ofertas válidas hasta el <b>' + dias[0] + '</b>.' :
      dias.length === 2 ? 'Ofertas válidas hasta el <b>' + dias[0] + '</b> o el <b>' + dias[1] + '</b>: cada juego indica la suya.' :
      'Cada oferta indica hasta cuándo es válida.';
    var tema = temaComun(visibles);
    return tema ? '<strong class="aviso-titulo">' + escapar(nombrePromosDe(visibles)) + '</strong><span>' + texto + '</span>' : texto;
  }
  // "Especial Navidad" si todas las ofertas de la lista son de la misma promoción; si no, "Ofertas".
  function nombrePromosDe(lista) {
    var nombres = [];
    lista.forEach(function (j) { if (j._o && nombres.indexOf(j._o.promo) < 0) nombres.push(j._o.promo); });
    return nombres.length === 1 ? nombres[0] || PROMO_DEFECTO : 'Ofertas';
  }

  // ---------- Consolas ----------
  // Arriba de la lista: cuenta primaria y cómo se paga.
  function pintarAclaracion() {
    var pagas = conCuotas ? 'Pagás contado, por transferencia o en 3 cuotas sin interés.' : 'Pagás en efectivo o por transferencia.';
    $('aclaracion').textContent = 'Cuenta primaria: lo jugás desde tu propio usuario. ' + pagas;
  }

  // "gta ps4", "ps5 fifa": la consola escrita en la búsqueda filtra por consola y no se busca como palabra del nombre.
  // Vale cualquier número: con una consola que no vendemos no hay resultados y sale el mensaje de siempre.
  var CONSOLA_EN_TEXTO = /(^|\s)ps\s?(\d)(?=\s|$)/i;
  function separarConsola(texto) {
    var m = CONSOLA_EN_TEXTO.exec(texto || '');
    if (!m) return { texto: texto, consola: '' };
    return { texto: (texto.slice(0, m.index) + ' ' + texto.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(),
             consola: 'PS' + m[2] };
  }

  function escapar(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- Lista visible ----------

  // La consola de la pestaña, salvo que la búsqueda nombre una ("gta ps4": esa ya está en el texto).
  function consolaElegida() {
    if (estado.texto && separarConsola(estado.texto).consola) return '';
    return /^(populares|ofertas|psplus)$/.test(estado.consola) ? '' : estado.consola;
  }
  function ordenAuto() {
    return estado.texto ? 'parecido' : estado.consola === 'populares' ? 'popular' : estado.consola === 'ofertas' ? 'descuento' : 'nombre';
  }

  function tieneGenero(j, g) { return (j.generos || []).indexOf(g) >= 0; }

  // La lista sin género ni orden para lo elegido arriba (modo: 'populares', 'ofertas', '', 'PS4' o 'PS5').
  function listaBase(modo) {
    var base, escrito = separarConsola(estado.texto);
    if (estado.texto) {
      // Buscando se busca en todo el catálogo, aunque esté elegido Populares. Si lo buscado es un género
      // ("terror", "rpg"), después de los que se llaman así van todos los de ese género. Solo "ps4": todos los de PS4.
      if (!escrito.texto) base = juegos.slice();
      else {
        base = buscador.buscar(escrito.texto).map(function (r) { return r.juego; });
        var g = buscador.genero(escrito.texto);
        if (g) base = base.concat(juegos.filter(function (j) { return tieneGenero(j, g) && base.indexOf(j) < 0; }));
      }
      if (escrito.consola) base = base.filter(function (j) { return j.consola.indexOf(escrito.consola) >= 0; });
    } else if (modo === 'populares') {
      base = juegos.filter(function (j) { return j.popular; });
    } else if (modo === 'ofertas') {
      base = juntarConsolas(juegos.filter(function (j) { return j._o; }));
    } else {
      base = juegos.slice();
    }
    // La consola escrita en la búsqueda ("gta ps4") manda sobre la pestaña elegida.
    var consola = /^(populares|ofertas|psplus)$/.test(modo) || (estado.texto && escrito.consola) ? '' : modo;
    if (consola) base = base.filter(function (j) { return j.consola.indexOf(consola) >= 0; });
    return base;
  }

  function calcularLista() {
    var base = listaBase(estado.consola);
    if (estado.genero) base = base.filter(function (j) { return tieneGenero(j, estado.genero); });
    var orden = estado.orden === 'auto' ? ordenAuto() : estado.orden;
    if (orden === 'menor') base.sort(function (a, b) { return a._precio - b._precio; });
    else if (orden === 'mayor') base.sort(function (a, b) { return b._precio - a._precio; });
    else if (orden === 'descuento') base.sort(function (a, b) {
      return descuento(b._o) - descuento(a._o) || a.nombre.localeCompare(b.nombre, 'es');
    });
    else if (orden === 'nombre') base.sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    else if (orden === 'popular') base.sort(function (a, b) { return a.popular - b.popular; });
    return base;
  }

  // Solo en la sección de ofertas: si el mismo juego está en oferta en PS4 y en PS5 al mismo precio, con la
  // misma promo y hasta el mismo día, va en una sola tarjeta "PS4/PS5" (el WhatsApp dice "para PS4/PS5" y la
  // consola se pregunta por chat). Precio anterior: el más bajo de los dos. Si en PS5 es la "Versión PS4", la
  // ficha lo aclara. Con precios distintos, y fuera de la sección (Todos, PS4, PS5, búsqueda), van separados.
  var RETRO = 'Versión PS4';
  function sinRetro(j) { return (j.etiquetas || []).filter(function (e) { return e !== RETRO; }); }
  function claveOferta(j) {
    return [buscador.normalizar(j.nombre), sinRetro(j).join('|'), j._o.contado, j._o.promo, j._o.hasta, tieneDemora(j)].join('#');
  }
  function juntarConsolas(base) {
    var grupos = {}, hechos = {};
    base.forEach(function (j) { (grupos[claveOferta(j)] = grupos[claveOferta(j)] || []).push(j); });
    return base.map(function (j) {
      var k = claveOferta(j), g = grupos[k];
      var ps4 = g.filter(function (x) { return x.consola === 'PS4'; });
      var ps5 = g.filter(function (x) { return x.consola === 'PS5'; });
      if (g.length !== 2 || ps4.length !== 1 || ps5.length !== 1) return j;
      if (hechos[k]) return null;
      hechos[k] = true;
      var a = ps4[0], b = ps5[0], retro = (b.etiquetas || []).indexOf(RETRO) >= 0, u = {};
      Object.keys(a).forEach(function (c) { u[c] = a[c]; });
      if (!retro && b.imagen) { u.imagen = b.imagen; u.imagen_grande = b.imagen_grande; }
      u.consola = 'PS4/PS5';
      u.etiquetas = sinRetro(a);
      u.ps5_es_ps4 = retro;
      u._ps4 = a; u._ps5 = b;          // para el pedido: se agrega el de la consola que se elija
      u._o = { promo: a._o.promo, contado: a._o.contado, hasta: a._o.hasta,
               precio_normal: a._o.precio_normal && b._o.precio_normal,
               anterior: Math.min(a._o.anterior || 0, b._o.anterior || 0),
               ref: [a._o.ref, b._o.ref].filter(function (r, i, l) { return r && l.indexOf(r) === i; }).join('/') };
      u._precio = u._o.contado;
      return u;
    }).filter(Boolean);
  }

  // La primera opción del orden dice qué hace "auto" ahora. "A a Z" no se repite cuando auto ya es A a Z.
  // (Las opciones se sacan y se ponen porque Safari de iPhone ignora <option hidden>.)
  var opcionNombre = orden.querySelector('[value="nombre"]');
  function actualizarOrden() {
    var auto = ordenAuto();
    orden.querySelector('[value="auto"]').textContent = NOMBRE_AUTO[auto];
    if (auto === 'nombre') {
      if (estado.orden === 'nombre') estado.orden = 'auto';
      if (opcionNombre.parentNode) orden.removeChild(opcionNombre);
    } else if (!opcionNombre.parentNode) {
      orden.insertBefore(opcionNombre, orden.options[1] || null);
    }
    orden.value = estado.orden;
  }

  function tarjeta(j, indice) {
    // Nada va encima de la tapa: la consola y las etiquetas (Versión PS4, Preventa, Solo DLC) van debajo.
    var etiquetas = '<span class="etiqueta consola">' + escapar(j.consola) + '</span>' +
      (j._o ? etiquetaOferta(j._o) : '') +
      etiquetasDe(j).map(function (e) {
        return '<span class="etiqueta">' + escapar(e) + '</span>';
      }).join('');
    var tapa = j.imagen
      ? '<img src="/' + escapar(j.imagen) + '" alt="" width="480" height="605" loading="lazy" decoding="async" onload="this.classList.add(\'lista\')" onerror="this.parentNode.classList.add(\'falta\');this.remove()">'
      : '';
    // La tapa y el nombre llevan a la página del juego (js/enlaces.js).
    var ruta = escapar(window.MPLEnlaces.ruta(j.nombre, j.consola));
    return '<li class="juego">' +
      '<a class="tapa' + (j.imagen ? '' : ' falta') + '" href="' + ruta + '" tabindex="-1" aria-hidden="true">' +
        '<span class="sin-tapa">' + escapar(j.nombre) + '</span>' + tapa +
      '</a>' +
      '<div class="datos">' +
        '<div class="etiquetas">' + etiquetas + '</div>' +
        '<h3 class="titulo-juego"><a class="abrir-ficha" href="' + ruta + '">' +
          '<span class="nombre">' + escapar(j.nombre) + '</span>' +
          '<span class="ver-detalles">Ver detalles' + ICONO_FLECHA + '</span>' +
        '</a></h3>' +
        '<p class="precio' + (j._o ? ' en-oferta' : '') + '">' + cartelPrecio(j) + '</p>' +
        '<button class="boton-pedir" type="button" data-pedir="' + indice + '">' + ICONO_WA + 'Pedir</button>' +
        botonAgregarJuego(j) +
      '</div>' +
    '</li>';
  }

  function pintar(desdeCero) {
    if (!enPortada) return;
    // PS Plus elegido y sin buscar: se ve la sección de planes en vez de la lista. Buscando, se busca en los juegos.
    var enPsPlus = estado.consola === 'psplus' && !estado.texto;
    contenido.classList.toggle('en-psplus', enPsPlus);
    if (enPsPlus) pintarPsPlus();
    if (desdeCero) {
      actualizarOrden();
      lista = calcularLista();
      mostrados = 0;
      grilla.innerHTML = '';
    }
    var hasta = Math.min(lista.length, mostrados + POR_TANDA), html = '';
    for (var i = mostrados; i < hasta; i++) html += tarjeta(lista[i], i);
    grilla.insertAdjacentHTML('beforeend', html);
    mostrados = hasta;

    var hay = lista.length > 0;
    var aviso = $('aviso-ofertas');
    aviso.hidden = estado.consola !== 'ofertas' || !hay;
    if (!aviso.hidden) aviso.innerHTML = avisoOfertas(lista);
    var temaAviso = aviso.hidden ? '' : temaComun(lista);
    aviso.className = 'aviso-ofertas' + (temaAviso ? ' tema-' + temaAviso : '');
    sinResultados.hidden = hay || !juegos.length;
    cargarMas.hidden = mostrados >= lista.length;
    if (!cargarMas.hidden) cargarMas.textContent = 'Cargar más juegos (quedan ' + formato.format(lista.length - mostrados) + ')';
    conteo.textContent = !hay ? '' :
      formato.format(lista.length) + (lista.length === 1 ? ' juego' : ' juegos') +
      (estado.texto ? ' para “' + estado.texto + '”' : estado.consola === 'populares' ? ' populares' :
        estado.consola === 'ofertas' ? ' en oferta' : '') +
      (estado.genero ? ' de ' + estado.genero : '') +
      (consolaElegida() ? (estado.genero ? ' para ' : ' de ') + consolaElegida() : '');
    pintarBotonGenero();
    if (desdeCero) anotarDireccion();
  }

  // ---------- La portada recuerda dónde estabas ----------
  // Lo elegido queda en la dirección ("/?ver=ps5&genero=Terror", "/?buscar=gta"): se puede compartir y, al volver de
  // la página de un juego, la lista está como la dejaste, en el mismo lugar. Google toma siempre "/" (canonical).
  var VER = { ofertas: 'ofertas', '': 'todos', PS5: 'ps5', PS4: 'ps4' }, GUARDADO_PORTADA = 'mpl-portada', VOLVER = 'mpl-volver';
  var portadaLista = false;          // recién con la lista armada se anota la dirección

  function direccionPortada() {
    var q = [];
    if (estado.texto) q.push('buscar=' + encodeURIComponent(estado.texto));
    if (VER[estado.consola]) q.push('ver=' + VER[estado.consola]);
    if (estado.genero) q.push('genero=' + encodeURIComponent(estado.genero));
    if (estado.orden !== 'auto') q.push('orden=' + estado.orden);
    return '/' + (q.length ? '?' + q.join('&') : '') + (estado.consola === 'psplus' ? '#ps-plus' : '');
  }
  function anotarDireccion() {
    if (!portadaLista) return;
    try { history.replaceState(history.state, '', direccionPortada()); } catch (e) { /* Safari limita cuántas veces: no pasa nada */ }
  }
  function leerDireccion() {
    var q = {};
    location.search.slice(1).split('&').forEach(function (par) {
      var i = par.indexOf('=');
      if (i > 0) try { q[par.slice(0, i)] = decodeURIComponent(par.slice(i + 1).replace(/\+/g, ' ')); } catch (e) { /* mal escrita: se ignora */ }
    });
    if (q.buscar) {
      busqueda.value = q.buscar.slice(0, 80);
      estado.texto = busqueda.value.trim();
      limpiar.hidden = !estado.texto;
    }
    Object.keys(VER).forEach(function (c) { if (q.ver === VER[c] && (c !== 'ofertas' || hayOfertas())) elegirConsola(c); });
    if (q.genero && listaGeneros().indexOf(q.genero) >= 0) {
      estado.genero = q.genero;
      if (estado.consola === 'populares') elegirConsola('');
    }
    if (/^(nombre|menor|mayor)$/.test(q.orden || '')) estado.orden = q.orden;
  }
  function guardarLugar() {
    try {
      sessionStorage.setItem(GUARDADO_PORTADA, JSON.stringify({ url: direccionPortada(), mostrados: mostrados, y: Math.round(window.pageYOffset) }));
    } catch (e) { /* sin almacenamiento: se vuelve al principio */ }
  }
  // Solo al volver (atrás, "Volver a los juegos" o recargar): entrando de nuevo se empieza desde arriba.
  function volverAlLugar() {
    var lugar = null, volvio = false;
    try {
      lugar = JSON.parse(sessionStorage.getItem(GUARDADO_PORTADA) || 'null');
      volvio = sessionStorage.getItem(VOLVER) === '1';
      sessionStorage.removeItem(VOLVER);
    } catch (e) { return; }
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (!lugar || lugar.url !== direccionPortada() || !(volvio || (nav && /^(back_forward|reload)$/.test(nav.type)))) return;
    while (mostrados < lugar.mostrados && mostrados < lista.length) pintar(false);
    document.dispatchEvent(new CustomEvent('mpl:volvio'));      // la lista ya se vio: no vuelve a aparecer de a una
    window.scrollTo(0, lugar.y || 0);
  }
  if (enPortada) window.addEventListener('pagehide', guardarLugar);
  // El celular suele guardar la página entera al salir ("atrás" es instantáneo): lo agregado mientras tanto en la página
  // de un juego se vuelve a leer, y las ofertas que vencieron se van.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !pedidoListo) return;
    pedido = P.leer(almacen);
    refrescarIds();
    refrescarOfertas();
    sincronizarPedido(false);
  });

  // ---------- Género: botón en la línea del orden y hoja desde abajo con cuántos juegos hay de cada uno ----------
  var botonGenero = $('boton-genero'), hojaGeneros = $('hoja-generos');

  function listaGeneros() {
    var orden = (generos.lista || []).slice();
    juegos.forEach(function (j) { (j.generos || []).forEach(function (g) { if (orden.indexOf(g) < 0) orden.push(g); }); });
    return orden;
  }
  function pintarBotonGenero() {
    botonGenero.hidden = !juegos.some(function (j) { return j.generos && j.generos.length; });
    botonGenero.setAttribute('aria-pressed', String(!!estado.genero));
    $('genero-elegido').textContent = estado.genero || 'Género';
  }
  function abrirGeneros() {
    // Se cuenta sobre lo que se va a ver: Populares pasa a Todos al elegir un género.
    var modo = /^(populares|psplus)$/.test(estado.consola) ? '' : estado.consola;
    var base = listaBase(modo), cuenta = {};
    base.forEach(function (j) { (j.generos || []).forEach(function (g) { cuenta[g] = (cuenta[g] || 0) + 1; }); });
    var consola = /^PS[45]$/.test(modo) && !(estado.texto && separarConsola(estado.texto).consola) ? modo : '';
    $('generos-nota').textContent = 'Cuántos juegos hay de cada uno' + (estado.texto ? ' para “' + estado.texto + '”' :
      modo === 'ofertas' ? ' en oferta' : '') + (consola ? ' de ' + consola : '') + '.';
    var opcion = function (valor, nombre, n) {
      return '<button type="button" data-genero="' + escapar(valor) + '" aria-pressed="' + (estado.genero === valor) + '">' +
        '<strong>' + escapar(nombre) + '</strong><span>' + formato.format(n) + '</span></button>';
    };
    $('generos-lista').innerHTML = opcion('', 'Todos los géneros', base.length) +
      listaGeneros().filter(function (g) { return cuenta[g] || estado.genero === g; })
        .map(function (g) { return opcion(g, g, cuenta[g] || 0); }).join('');
    if (typeof hojaGeneros.showModal === 'function') hojaGeneros.showModal(); else hojaGeneros.setAttribute('open', '');
  }
  function cerrarGeneros() { if (hojaGeneros.open) { if (hojaGeneros.close) hojaGeneros.close(); else hojaGeneros.removeAttribute('open'); } }
  botonGenero.addEventListener('click', abrirGeneros);
  hojaGeneros.addEventListener('click', function (e) {
    if (e.target === hojaGeneros) return cerrarGeneros();       // tocar fuera de la lista la cierra
    var b = e.target.closest('[data-genero]');
    if (!b) return;
    estado.genero = b.getAttribute('data-genero');
    if (estado.genero && /^(populares|psplus)$/.test(estado.consola)) elegirConsola('');
    cerrarGeneros();
    pintar(true);
  });

  // ---------- Controles ----------

  var espera;
  busqueda.addEventListener('input', function () {
    limpiar.hidden = !busqueda.value;
    if (!enPortada) return;          // en las otras páginas, al tocar "Buscar" en el teclado va a la portada con lo escrito
    clearTimeout(espera);
    espera = setTimeout(function () {
      estado.texto = busqueda.value.trim();
      pintar(true);
    }, 160);
  });

  limpiar.addEventListener('click', function () {
    busqueda.value = '';
    busqueda.dispatchEvent(new Event('input'));
    busqueda.focus();
  });

  function elegirConsola(valor) {
    estado.consola = valor;
    if (!enPortada) return;
    if (/^(populares|psplus)$/.test(valor)) estado.genero = '';      // Populares y PS Plus van sin género
    botonesConsola.forEach(function (o) { o.setAttribute('aria-pressed', String(o.getAttribute('data-consola') === valor)); });
    pintarAclaracion();
  }
  botonesConsola.forEach(function (b) {
    b.addEventListener('click', function () {
      var valor = b.getAttribute('data-consola');
      // PS Plus arranca en la consola que estaba elegida en los filtros (PS4 o PS5); si no, en PS5.
      if (valor === 'psplus' && estado.consola !== 'psplus') consolaInicialPs(estado.consola);
      elegirConsola(valor);
      pintar(true);
      // PS Plus es mucho más corto que la lista: si se eligió desde abajo, se sube al principio de la sección.
      if (valor === 'psplus' && contenido.getBoundingClientRect().top < 0) {
        contenido.scrollIntoView({ behavior: reducirMovimiento.matches ? 'auto' : 'smooth' });
      }
    });
  });

  var buscadorForma = busqueda.closest && busqueda.closest('form');
  if (buscadorForma) buscadorForma.addEventListener('submit', function (e) {
    if (enPortada || !busqueda.value.trim()) e.preventDefault();
    if (enPortada) busqueda.blur();          // esconde el teclado: los resultados ya están abajo
  });

  // ---------- PS Plus ----------
  // Precios: catalog.json "ps_plus" ({consola: {plan: {meses: {contado, cuota?}}}}), los pone el bot con la Ganancia
  // PS Plus; cada consola con su propio precio. Textos: psplus.json. Una consola a la que le falta algún precio no
  // aparece en el selector; sin ninguna (o sin los textos), la sección y su botón no se muestran.
  var contenido = $('contenido'), seccionPsPlus = $('ps-plus'), botonPsPlus = document.querySelector('[data-consola="psplus"]');
  var MESES_PS = ['1', '3', '12'], CONSOLAS_PS = ['PS4', 'PS5'], psPlus = null, mesesPs = '1', consolaPs = 'PS5';

  function nombreDuracion(m) { return m === '1' ? '1 mes' : m + ' meses'; }

  function prepararPsPlus(precios, textos) {
    var planes = textos && textos.planes;
    var consolas = CONSOLAS_PS.filter(function (c) {
      var porPlan = precios && precios[c];
      return porPlan && planes && planes.length && planes.every(function (p) {
        return porPlan[p.id] && MESES_PS.every(function (m) {
          if (porPlan[p.id][m]) aplicarLuego(porPlan[p.id][m], Date.now());
          return porPlan[p.id][m] && porPlan[p.id][m].contado > 0; });
      });
    });
    psPlus = consolas.length ? { precios: precios, textos: textos, consolas: consolas } : null;
    if (psPlus && MESES_PS.indexOf(String(textos.duracion_inicial)) >= 0) mesesPs = String(textos.duracion_inicial);
    consolaInicialPs('');
    if (botonPsPlus) {
      botonPsPlus.hidden = !psPlus;
      botonPsPlus.parentNode.classList.toggle('con-psplus', !!psPlus);
    }
    if (!psPlus && estado.consola === 'psplus') elegirConsola(juegos.some(function (j) { return j.popular; }) ? 'populares' : '');
  }

  // La consola elegida en los filtros si tiene precios; si no, PS5; si PS5 no tiene, la que haya.
  function consolaInicialPs(filtro) {
    if (!psPlus) return;
    var c = psPlus.consolas;
    consolaPs = c.indexOf(filtro) >= 0 ? filtro : c.indexOf('PS5') >= 0 ? 'PS5' : c[0];
  }

  function precioPs(plan, m) { return psPlus.precios[consolaPs][plan][m]; }

  // Ahorro contra pagar mes a mes, con el precio mensual de la misma consola.
  function ahorroPs(plan, m) {
    return m === '1' ? 0 : Math.max(0, precioPs(plan, '1').contado * +m - precioPs(plan, m).contado);
  }

  function selectorPs(clase, nombre, dato, opciones, actual, texto) {
    return '<div class="' + clase + '" role="group" aria-label="' + nombre + '">' +
      opciones.map(function (o) {
        return '<button type="button" data-' + dato + '="' + o + '" aria-pressed="' + (o === actual) + '">' + texto(o) + '</button>';
      }).join('') +
    '</div>';
  }

  function pintarPsPlus() {
    if (!psPlus) return;
    var t = psPlus.textos;
    seccionPsPlus.innerHTML =
      '<h2 class="titulo" id="psplus-titulo">' + escapar(t.titulo || 'PS Plus') + '</h2>' +
      (t.bajada ? '<p class="aclaracion">' + escapar(t.bajada) + '</p>' : '') +
      '<div class="psplus-selectores">' +
        selectorPs('psplus-consola', 'Consola', 'consola-ps', psPlus.consolas, consolaPs, function (c) { return c; }) +
        selectorPs('psplus-duracion', 'Duración', 'meses', MESES_PS, mesesPs, nombreDuracion) +
      '</div>' +
      '<ul class="psplus-planes">' +
        t.planes.map(function (p) {
          var precio = precioPs(p.id, mesesPs), ahorro = ahorroPs(p.id, mesesPs);
          return '<li class="plan plan-' + escapar(p.id) + '">' +
            '<h3 class="plan-nombre">' + escapar(p.nombre) + '</h3>' +
            (p.para_quien ? '<p class="plan-para">' + escapar(p.para_quien) + '</p>' : '') +
            '<ul class="plan-incluye">' + (p.incluye || []).map(function (x) { return '<li>' + escapar(x) + '</li>'; }).join('') + '</ul>' +
            '<p class="plan-precio">' +
              '<span class="rotulo">' + rotuloPago() + ' · ' + nombreDuracion(mesesPs) + ' · ' + consolaPs + '</span>' +
              '<span class="contado">' + pesos(precio.contado) + '</span>' + lineaCuotas(precio) +
              (ahorro ? '<span class="ahorro">Ahorrás ' + pesos(ahorro) + ' contra pagar mes a mes</span>' : '') +
              (precio.demora ? '<span class="plan-demora">' + escapar(avisoDemora('plan')) + '</span>' : '') +
            '</p>' +
            '<button class="boton-pedir" type="button" data-plan="' + escapar(p.id) + '">' + ICONO_WA + 'Pedir</button>' +
            botonAgregar('p|' + p.id + '|' + mesesPs + '|' + consolaPs,
              'PS Plus ' + p.nombre + ' por ' + nombreDuracion(mesesPs) + ' para ' + consolaPs) +
          '</li>';
        }).join('') +
      '</ul>';
  }

  seccionPsPlus.addEventListener('click', function (e) {
    var opcion = e.target.closest('[data-meses], [data-consola-ps]');
    if (opcion) {
      var esConsola = opcion.hasAttribute('data-consola-ps');
      if (esConsola) consolaPs = opcion.getAttribute('data-consola-ps'); else mesesPs = opcion.getAttribute('data-meses');
      pintarPsPlus();
      seccionPsPlus.querySelector(esConsola ? '[data-consola-ps="' + consolaPs + '"]' : '[data-meses="' + mesesPs + '"]').focus();
      return;
    }
    var boton = e.target.closest('[data-plan]');
    if (!boton) return;
    var plan = psPlus.textos.planes.filter(function (p) { return p.id === boton.getAttribute('data-plan'); })[0];
    var elegido = precioPs(plan.id, mesesPs), precio = pesos(elegido.contado);
    // Con el saludo de abrirHoja: "¡Hola Mateo! Quiero PS Plus Extra por 12 meses para PS5. Efectivo o transferencia: $147.999."
    abrirHoja('Quiero PS Plus ' + plan.nombre + ' por ' + nombreDuracion(mesesPs) + ' para ' + consolaPs +
      '. Efectivo o transferencia: ' + precio + '.' + (elegido.demora ? mensajeDemora() : ''),
      'PS Plus ' + plan.nombre + ' · ' + nombreDuracion(mesesPs) + ' · ' + consolaPs + ' · ' + precio);
  });

  orden.addEventListener('change', function () {
    estado.orden = orden.value;
    pintar(true);
  });

  cargarMas.addEventListener('click', function () { pintar(false); });

  // ---------- WhatsApp ----------

  function mensajeJuego(j) {
    return 'Quiero pedir ' + j.nombre + ' para ' + j.consola + ', cuenta primaria. ' + textoPrecio(j) +
      (pideCasco(j) ? ' Ya vi que necesita casco de realidad virtual.' : '') + (tieneDemora(j) ? mensajeDemora() : '') + referencia(j);
  }

  // Última línea del pedido, para saber de dónde sale el precio: "Ref. O7" (oferta del Issue #7), "Ref. S" (copia de
  // nuestro stock). Con el precio normal no va nada. Qué es cada código lo dice la pestaña Referencias de la planilla.
  function referencia(j) {
    var ref = j._o ? j._o.ref : j.ref;
    return ref ? '\nRef. ' + ref : '';
  }

  function textoPrecio(j) {
    return (j._o ? 'Precio en oferta: ' : 'Precio: ') + pesos(j._precio) + '.';
  }

  // abrirHoja (js/contacto.js): el mensaje llega con el saludo a quien se eligió ("¡Hola Mateo! ...").

  function pedir(j) {
    abrirHoja(mensajeJuego(j), j.nombre + ' · ' + j.consola + ' · ' + pesos(j._precio) +
      (j._o ? ' · oferta hasta el ' + diaMes(j._o.hasta) : '') + (tieneDemora(j) ? ' · la entrega demora más' : ''));
  }

  grilla.addEventListener('click', function (e) {
    var boton = e.target.closest('[data-pedir]');
    if (boton) pedir(lista[+boton.getAttribute('data-pedir')]);
  });

  // ---------- Página de un juego (/juegos/…/) ----------
  // La arma herramientas/armar.py con la descripción, las fotos y el precio del día, así se lee al instante y la ve
  // Google. Acá, con catalog.json recién leído, se ponen al día el precio, la oferta y la demora, y se elige la consola.

  // El juego de esta página en cada consola: {PS5: juego, PS4: juego}.
  function consolasJuego() {
    var clave = cuerpo.getAttribute('data-juego'), hay = {};
    juegos.forEach(function (j) { if (!hay[j.consola] && window.MPLEnlaces.slug(j.nombre) === clave) hay[j.consola] = j; });
    return hay;
  }
  var consolaJuego = '';
  function consolaDelHash() { var m = /^#(ps[45])$/i.exec(location.hash); return m ? m[1].toUpperCase() : ''; }

  function datosJuego(j) {
    // "audio_oferta": el idioma es el de las cuentas de la oferta; vencida, no se sabe y no se muestra.
    return [['Consola', j.consola + (esRetro(j) ? ' (versión de PS4)' : '')],
            ['Audio', j.audio_oferta && !conOferta(j) ? '' : j.audio], ['Peso', j.peso], ['Género', (j.generos || []).join(', ')]]
      .filter(function (d) { return d[1]; })
      .map(function (d) { return '<dt>' + d[0] + '</dt><dd>' + escapar(d[1]) + '</dd>'; }).join('');
  }

  function pintarJuego() {
    var hay = consolasJuego(), nombres = Object.keys(hay).sort().reverse();       // PS5 primero
    var compra = $('pj-compra'), selector = $('pj-consolas');
    if (!nombres.length) {
      // Hoy no se vende (o terminó la oferta por la que estaba): la página sigue, con la consulta por WhatsApp.
      selector.hidden = true;
      compra.innerHTML = '<p class="ficha-nota">Hoy no está en el catálogo. Puede que lo tengamos igual: preguntanos por WhatsApp.</p>' +
        '<button class="boton-pedir" type="button" data-consultar-juego>' + ICONO_WA + 'Consultar</button>';
      return;
    }
    consolaJuego = hay[consolaJuego] ? consolaJuego : hay[consolaDelHash()] ? consolaDelHash() : nombres[0];
    var j = hay[consolaJuego];
    selector.hidden = nombres.length < 2;
    selector.innerHTML = nombres.map(function (c) {
      return '<button type="button" data-pj-consola="' + c + '" aria-pressed="' + (c === consolaJuego) + '">' +
        '<strong>' + c + '</strong><span>' + pesos(hay[c]._precio) + '</span></button>';
    }).join('');
    $('pj-etiquetas').innerHTML = '<span class="etiqueta consola">' + escapar(j.consola) + '</span>' +
      (j._o ? etiquetaOferta(j._o) : '') +
      etiquetasDe(j).map(function (e) { return '<span class="etiqueta">' + escapar(e) + '</span>'; }).join('');
    var pre = preventaDe(j), foto = j.imagen_grande || j.imagen, tapa = $('pj-tapa');
    if (foto && tapa.getAttribute('src') !== '/' + foto) tapa.src = '/' + foto;
    $('pj-datos').innerHTML = datosJuego(j);
    compra.innerHTML =
      '<p class="precio' + (j._o ? ' en-oferta' : '') + '">' + cartelPrecio(j) + '</p>' +
      (pre && pre.fecha ? '<p class="ficha-nota">' + escapar(fechaLarga(pre.fecha)) + '.</p>' : '') +
      (esRetro(j) ? '<p class="ficha-nota">En PS5 se juega la versión de PS4.</p>' : '') +
      (pideCasco(j) ? '<p class="ficha-nota">Para jugarlo necesitás un casco de realidad virtual de PlayStation (no viene incluido).</p>' : '') +
      (tieneDemora(j) ? '<p class="ficha-nota">' + escapar(avisoDemora('juego')) + '</p>' : '') +
      '<button class="boton-pedir" type="button" data-pedir-juego>' + ICONO_WA + 'Pedir</button>' +
      botonAgregarJuego(j);
  }

  // Los precios de las listas (/ps5/, "También te puede gustar"…): cada uno dice de qué juego y consola es.
  function pintarPrecios() {
    var marcas = document.querySelectorAll('[data-precio]');
    if (!marcas.length) return;
    var precios = {};
    juegos.forEach(function (j) {
      var s = window.MPLEnlaces.slug(j.nombre);
      precios[s + '|' + j.consola] = j._precio;
      precios[s] = Math.min(precios[s] || Infinity, j._precio);
    });
    for (var i = 0; i < marcas.length; i++) {
      var precio = precios[marcas[i].getAttribute('data-precio')], fila = marcas[i].closest('li');
      if (precio) marcas[i].textContent = pesos(precio);
      if (fila) fila.hidden = !precio;          // ya no está: no se ofrece
    }
  }

  function pintarPagina() {
    if (pagina === 'juego') pintarJuego();
    if (pagina === 'psplus') pintarPsPlus();
    if (!enPortada) pintarPrecios();
  }

  if (pagina === 'juego') {
    var nombreJuego = cuerpo.getAttribute('data-nombre') || '';
    $('contenido').addEventListener('click', function (e) {
      var opcion = e.target.closest('[data-pj-consola]');
      if (opcion) {
        consolaJuego = opcion.getAttribute('data-pj-consola');
        try { history.replaceState(history.state, '', '#' + consolaJuego.toLowerCase()); } catch (x) { /* sin historial: igual cambia */ }
        pintarJuego();
        $('pj-consolas').querySelector('[data-pj-consola="' + consolaJuego + '"]').focus();
        return;
      }
      if (e.target.closest('[data-pedir-juego]')) {
        var j = consolasJuego()[consolaJuego];
        if (j) pedir(j); else abrirHoja('Quiero pedir ' + nombreJuego + '. ¿Lo tienen?', nombreJuego);          // sin catálogo (sin señal)
        return;
      }
      if (e.target.closest('[data-consultar-juego]')) return abrirHoja('Quiero consultar por ' + nombreJuego + '. ¿Lo tienen?', nombreJuego);
      var flecha = e.target.closest('.fotos-flecha');
      if (flecha) {
        var tira = $('pj-fotos').querySelector('.fotos-tira');
        irAFoto(tira, fotoActual(tira) + (flecha.classList.contains('anterior') ? -1 : 1), !reducirMovimiento.matches);
      }
      var foto = e.target.closest('.fotos-tira img');
      if (foto) abrirVisor(Array.prototype.indexOf.call(foto.parentNode.children, foto));
      if (e.target.closest('#pj-compartir')) compartir();
    });
    window.addEventListener('hashchange', function () {
      if (consolaDelHash() && pedidoListo) { consolaJuego = consolaDelHash(); pintarJuego(); }
    });
    prepararFotos();
  }

  // "Volver a los juegos": si se vino de la portada, es el "atrás" de siempre; si no (de otro juego), a la portada como
  // había quedado. Entrando directo desde un link, a la portada.
  document.addEventListener('click', function (e) {
    var volver = e.target.closest('[data-volver]');
    if (!volver || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var desde = document.createElement('a');
    desde.href = document.referrer || '';
    if (document.referrer && desde.host === location.host && desde.pathname === '/' && history.length > 1) {
      e.preventDefault();
      return history.back();
    }
    try {
      var lugar = JSON.parse(sessionStorage.getItem(GUARDADO_PORTADA) || 'null');
      if (lugar && /^\/(\?|#|$)/.test(lugar.url)) {
        sessionStorage.setItem(VOLVER, '1');
        volver.href = lugar.url;
      }
    } catch (x) { /* sin almacenamiento: al principio de la portada */ }
  });

  // El menú de compartir del celular; si no hay, se copia el link.
  function compartir() {
    var url = location.origin + location.pathname, texto = $('pj-compartir-texto');
    function decir(t) { texto.textContent = t; setTimeout(function () { texto.textContent = 'Compartir'; }, 1800); }
    if (navigator.share) return navigator.share({ title: nombreJuego + ' · MPL Juegos Digitales', url: url }).catch(function () {});
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { decir('Link copiado'); }, function () { window.prompt('Copiá el link:', url); });
    } else window.prompt('Copiá el link:', url);
  }

  // ----- Fotos: la tira ya viene en la página; una foto que no carga se saca sin dejar hueco -----
  function prepararFotos() {
    var caja = document.getElementById('pj-fotos');
    if (!caja) return;
    var tira = caja.querySelector('.fotos-tira');
    function sacar(img) {
      if (!img.parentNode) return;
      img.remove();
      if (!tira.children.length) caja.hidden = true; else pintarPuntos(caja);
    }
    tira.querySelectorAll('img').forEach(function (img) {
      if (img.complete && !img.naturalWidth && img.loading !== 'lazy') return sacar(img);
      img.addEventListener('error', function () { sacar(img); });
    });
    tira.addEventListener('scroll', function () { marcarPunto(caja); }, { passive: true });
    if (tira.children.length) pintarPuntos(caja);
  }

  // La foto que se ve: la que está más cerca del borde izquierdo de la tira.
  function fotoActual(tira) {
    var base = tira.children[0].offsetLeft, mejor = 0, distancia = Infinity;
    for (var i = 0; i < tira.children.length; i++) {
      var d = Math.abs(tira.children[i].offsetLeft - base - tira.scrollLeft);
      if (d < distancia) { distancia = d; mejor = i; }
    }
    // Al final de la tira, la última (aunque no llegue al borde).
    if (tira.scrollLeft + tira.clientWidth >= tira.scrollWidth - 4) mejor = tira.children.length - 1;
    return mejor;
  }
  function irAFoto(tira, i, suave) {
    var hijo = tira.children[Math.max(0, Math.min(i, tira.children.length - 1))];
    if (!hijo) return;
    var izquierda = hijo.offsetLeft - tira.children[0].offsetLeft;
    if (tira.scrollTo) tira.scrollTo({ left: izquierda, behavior: suave ? 'smooth' : 'auto' }); else tira.scrollLeft = izquierda;
  }
  function pintarPuntos(caja) {
    var tira = caja.querySelector('.fotos-tira, .visor-tira'), puntos = caja.querySelector('.fotos-puntos');
    puntos.innerHTML = new Array(tira.children.length + 1).join('<span></span>');
    marcarPunto(caja);
  }
  function marcarPunto(caja) {
    var tira = caja.querySelector('.fotos-tira, .visor-tira');
    if (!tira || !tira.children.length) return;
    var actual = fotoActual(tira), puntos = caja.querySelectorAll('.fotos-puntos span');
    for (var i = 0; i < puntos.length; i++) puntos[i].classList.toggle('activo', i === actual);
    var ant = caja.querySelector('.anterior'), sig = caja.querySelector('.siguiente');
    if (ant) ant.disabled = actual === 0;
    if (sig) sig.disabled = actual === tira.children.length - 1;
  }

  // ---------- Visor: una foto a pantalla completa (se pasa con el dedo; la X, Esc o tocar afuera lo cierran) ----------
  var visor = $('visor'), visorTira = visor.querySelector('.visor-tira') || nada;
  function abrirVisor(desde) {
    var imgs = $('pj-fotos').querySelectorAll('.fotos-tira img');
    visorTira.innerHTML = Array.prototype.map.call(imgs, function (img) {
      return '<div class="visor-foto"><img src="' + escapar(img.getAttribute('src')) + '" alt="' + escapar(img.alt) + '" decoding="async"></div>';
    }).join('');
    if (typeof visor.showModal === 'function') visor.showModal(); else visor.setAttribute('open', '');
    pintarPuntos(visor);
    irAFoto(visorTira, desde, false);
    marcarPunto(visor);
  }
  function cerrarVisor() {
    if (!visor.open) return;
    if (visor.close) visor.close(); else visor.removeAttribute('open');
    // La tira de la página queda en la misma foto que se estaba viendo.
    var tira = $('pj-fotos').querySelector('.fotos-tira');
    if (tira) irAFoto(tira, fotoActual(visorTira), false);
  }
  visorTira.addEventListener('scroll', function () { marcarPunto(visor); }, { passive: true });
  visor.addEventListener('click', function (e) {
    if (e.target.closest('.visor-cerrar') || !e.target.closest('img')) cerrarVisor();
  });
  visor.addEventListener('cancel', function (e) { e.preventDefault(); cerrarVisor(); });

  // ---------- Destacado de la portada (destacado.json + precios del catálogo) ----------

  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // "19/11/2026" → las 00:00 de ese día en Argentina. Sin año o mal escrita: NaN (sigue en preventa hasta que
  // el catálogo le saque la marca).
  function salidaDe(fecha) {
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(fecha || '');
    if (!m) return NaN;
    function dos(n) { return ('0' + n).slice(-2); }
    return Date.parse((m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + dos(m[2]) + '-' + dos(m[1]) + 'T00:00:00-03:00');
  }

  // La preventa de un juego, o null si no tiene o si ya llegó el día de salida: desde las 00:00 de ese día (hora
  // de Argentina) se muestra y se pide como cualquier juego, aunque catalog.json todavía traiga "Preventa 19/11/2026"
  // (el robot la saca recién cuando la saca la tienda).
  function preventaDe(j) {
    for (var i = 0; i < (j.etiquetas || []).length; i++) {
      var m = /^preventa\s*(.*)$/i.exec(j.etiquetas[i]);
      if (!m) continue;
      var fecha = m[1].trim(), salida = salidaDe(fecha);
      return salida <= Date.now() ? null : { fecha: fecha, salida: salida };
    }
    return null;
  }

  // Las etiquetas que se ven en la tarjeta y en la ficha: la de preventa se va sola el día de salida.
  function etiquetasDe(j) {
    var pre = preventaDe(j);
    return (j.etiquetas || []).filter(function (e) { return pre || !/^preventa(\s|$)/i.test(e); });
  }

  function fechaLarga(texto) {
    var m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(texto || '');
    if (!m || +m[2] < 1 || +m[2] > 12) return texto ? 'Sale el ' + texto : '';
    return 'Sale el ' + (+m[1]) + ' de ' + MESES[+m[2] - 1] + (m[3] ? ' de ' + (m[3].length === 2 ? '20' + m[3] : m[3]) : '');
  }

  var destacado = $('destacado'), edicionesDestacado = [], destacadoCfg;

  function pintarDestacado(cfg) {
    if (!enPortada) return;
    destacadoCfg = cfg;
    destacado.classList.remove('cargando');
    var n = buscador.normalizar;
    edicionesDestacado = (cfg && cfg.activo !== false ? cfg.ediciones || [] : []).map(function (e) {
      var j = juegos.filter(function (x) { return n(x.nombre) === n(e.nombre) && (!cfg.consola || x.consola === cfg.consola); })[0];
      return j && { cfg: e, juego: j, preventa: preventaDe(j) };
    }).filter(Boolean);
    if (!edicionesDestacado.length) { destacado.hidden = true; return; }   // ya no está disponible

    var primera = edicionesDestacado[0].juego;
    var enPreventa = edicionesDestacado.filter(function (e) { return e.preventa; })[0];
    var tapa = primera.imagen_grande || primera.imagen;
    var ruta = escapar(window.MPLEnlaces.ruta(primera.nombre, primera.consola));
    // "texto" suele invitar a reservar: ya disponible, se lee "texto_disponible" (si no está, el mismo "texto").
    var bajada = enPreventa ? cfg.texto : (cfg.texto_disponible || cfg.texto);
    destacado.innerHTML =
      '<div class="destacado-cabeza">' +
        (tapa ? '<a class="destacado-enlace" href="' + ruta + '"><img class="destacado-tapa" src="/' + escapar(tapa) + '" alt="Tapa de ' + escapar(cfg.titulo || primera.nombre) + '" width="480" height="605" fetchpriority="high"></a>' : '') +
        '<div class="destacado-texto">' +
          '<span class="estado">' + (enPreventa ? 'Preventa' : 'Ya disponible') + '</span>' +
          '<h2 id="destacado-titulo"><a href="' + ruta + '">' + escapar(cfg.titulo || primera.nombre) + '</a></h2>' +
          (enPreventa && enPreventa.preventa.fecha ? '<p class="fecha">' + escapar(fechaLarga(enPreventa.preventa.fecha)) + '</p>' : '') +
          (bajada ? '<p class="bajada">' + escapar(bajada) + '</p>' : '') +
          '<div class="consola-destacado"><span class="etiqueta consola">' + escapar(primera.consola) + '</span></div>' +
          '<a class="ver-detalles" href="' + ruta + '">Ver detalles' + ICONO_FLECHA + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="ediciones' + (edicionesDestacado.length === 1 ? ' una' : '') + '">' +
        edicionesDestacado.map(function (e, i) {
          return '<div class="edicion">' +
            '<p class="precio">' +
              '<span class="edicion-nombre">' + escapar(e.cfg.titulo || e.juego.nombre) + '</span>' +
              (e.juego._o && descuento(e.juego._o) ? '<s class="anterior">' + pesos(e.juego._o.anterior) + '</s>' : '') +
              '<span class="contado">' + pesos(e.juego._precio) + '</span>' +
              (conCuotas ? lineaCuotas(pago(e.juego)) : '<span class="rotulo">' + rotuloPago() + '</span>') +
              (e.juego._o ? '<span class="vence">' + escapar(e.juego._o.promo) + ', hasta el ' + diaMes(e.juego._o.hasta) + '</span>' : '') +
              (tieneDemora(e.juego) ? '<span class="vence">' + escapar(avisoDemora('juego')) + '</span>' : '') +
            '</p>' +
            '<button class="boton-pedir" type="button" data-destacado="' + i + '">' + ICONO_WA + (e.preventa ? 'Reservar' : 'Pedir') + '</button>' +
            botonAgregarJuego(e.juego) +
          '</div>';
        }).join('') +
      '</div>';
  }

  destacado.addEventListener('click', function (e) {
    var b = e.target.closest('[data-destacado]');
    if (!b) return;
    var ed = edicionesDestacado[+b.getAttribute('data-destacado')], j = ed.juego;
    var nombre = ed.cfg.en_el_mensaje || j.nombre;
    abrirHoja('Quiero ' + (ed.preventa ? 'reservar ' : 'pedir ') + nombre + ' para ' + j.consola + ', cuenta primaria. ' + textoPrecio(j) +
      (pideCasco(j) ? ' Ya vi que necesita casco de realidad virtual.' : '') + (tieneDemora(j) ? mensajeDemora() : '') + referencia(j),
      nombre + ' · ' + j.consola + ' · ' + pesos(j._precio));
  });

  // ---------- Banners de la portada (js/banner.js) ----------
  // Al tocar uno, baja hasta su destino justo debajo de la barra fija: "#destacado" (GTA 6, con precios y el botón de pedir)
  // o "#contenido" (la lista). Si el destacado no se ve, va a la lista; si estaba abierto PS Plus, vuelve la lista.
  document.addEventListener('mpl-banner', function (e) {
    var destino = e.detail === '#destacado' && !destacado.hidden ? destacado : contenido;
    if (destino === contenido && estado.consola === 'psplus') {
      elegirConsola(juegos.some(function (j) { return j.popular; }) ? 'populares' : '');
      pintar(true);
    }
    var y = destino.getBoundingClientRect().top + window.pageYOffset - $('barra').offsetHeight;
    window.scrollTo({ top: Math.max(0, y), behavior: reducirMovimiento.matches ? 'auto' : 'smooth' });
    e.preventDefault();
  });

  $('consultar-busqueda').addEventListener('click', function () {
    var texto = estado.texto;
    abrirHoja('Estoy buscando ' + (texto || 'un juego') + (consolaElegida() ? ' para ' + consolaElegida() : '') + '. ¿Lo tienen?',
      'Te escribimos para preguntar por “' + texto + '”.');
  });

  // "Consultar" del encabezado y del pie.
  document.querySelectorAll('[data-consultar]').forEach(function (b) {
    b.addEventListener('click', function () {
      abrirHoja('Quería hacer una consulta sobre los juegos.', 'Elegí con quién seguir por WhatsApp.');
    });
  });

  var reducirMovimiento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- Pedido de varios juegos ----------
  // Qué se guarda, cómo queda el mensaje y qué se avisa: js/pedido.js. Acá, lo que se ve: el botón "Agregar al
  // pedido" de cada tarjeta, de la ficha, de los planes de PS Plus y del destacado; la barra "Tu pedido (3) · $X"
  // y la lista para revisar, sacar y enviar todo en un solo WhatsApp.
  var P = window.MPLPedido;
  var almacen = (function () { try { return window.localStorage; } catch (e) { return null; } })() ||
    { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
  var pedido = P.leer(almacen);        // lo guardado: qué juego y qué consola (nunca el precio)
  var porId = {};                      // identificador → juego de catalog.json (lo arma refrescarOfertas)
  var idsPedido = {};                  // identificadores que están en el pedido
  var vistoPedido = null;              // lo último que se mostró de cada cosa: {id: {nombre, consola, precio, enOferta}}
  var avisosPedido = [];               // cambios de precio o de disponibilidad que todavía no se leyeron
  var pedidoListo = false;             // recién con el catálogo cargado se sabe qué hay en el pedido
  var pedidoEnviado = false;           // ya se abrió WhatsApp con este pedido
  var avisoTope = false, avisoLargo = false, errorRelectura = false;
  var ICONO_TILDE = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9.5 16.2-4-4L4 13.6l5.5 5.5L20 8.6l-1.4-1.4z"/></svg>';
  var ICONO_X = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4Z"/></svg>';
  var barraPedido = $('pedido-barra'), hojaPedido = $('pedido'), hojaConsola = $('hoja-consola');
  var botonEnviar = $('pedido-enviar'), cuerpoPedido = hojaPedido.querySelector('.hoja-cuerpo');

  function esRetro(j) { return (j.etiquetas || []).indexOf(RETRO) >= 0; }
  function idJuego(j) { return P.id({ n: j.nombre, c: j.consola, v4: esRetro(j) }, buscador.normalizar); }
  function refrescarIds() {
    idsPedido = {};
    pedido.forEach(function (i) { idsPedido[P.id(i, buscador.normalizar)] = true; });
  }
  function plural(n) { return n + (n === 1 ? ' producto' : ' productos'); }
  function mostrar(dialogo) { if (typeof dialogo.showModal === 'function') dialogo.showModal(); else dialogo.setAttribute('open', ''); }
  function ocultar(dialogo) { if (dialogo.open) { if (dialogo.close) dialogo.close(); else dialogo.removeAttribute('open'); } }

  // Lo que va entre paréntesis en la línea del mensaje: "Versión PS4", "reserva, sale el 19/11/2026", "Solo DLC".
  function notasDe(j) {
    var notas = [], pre = preventaDe(j);
    if (esRetro(j)) notas.push(RETRO);
    if (pre) notas.push('reserva' + (pre.fecha ? ', sale el ' + pre.fecha : ''));
    if ((j.etiquetas || []).indexOf('Solo DLC') >= 0) notas.push('Solo DLC');
    if (pideCasco(j)) notas.push('necesita casco VR');
    if (tieneDemora(j)) notas.push(P.DEMORA);
    return notas;
  }

  // Lo guardado → lo que vale hoy según catalog.json (precio, oferta y Ref.). null si ya no está disponible.
  function resolver(item) {
    var clave = P.id(item, buscador.normalizar);
    if (typeof item.p === 'string') {
      var plan = psPlus && psPlus.consolas.indexOf(item.c) >= 0 &&
        psPlus.textos.planes.filter(function (p) { return p.id === item.p; })[0];
      var precio = plan && (psPlus.precios[item.c][item.p] || {})[item.m];
      if (!precio || !(precio.contado > 0)) return null;
      return { id: clave, tipo: 'psplus', nombre: 'PS Plus ' + plan.nombre + ' por ' + nombreDuracion(item.m),
               consola: item.c, notas: precio.demora ? [P.DEMORA] : [], precio: precio.contado, oferta: null, ref: '' };
    }
    var j = porId[clave];
    if (!j) return null;
    return { id: clave, tipo: 'juego', nombre: j.nombre, consola: j.consola, notas: notasDe(j), precio: j._precio,
             oferta: j._o ? { hasta: diaMes(j._o.hasta) } : null, ref: (j._o ? j._o.ref : j.ref) || '', juego: j };
  }

  function estadoPedido() {
    var resueltos = [], faltan = [];
    pedido.forEach(function (item) {
      var r = pedidoListo ? resolver(item) : null;
      if (r) resueltos.push(r);
      else faltan.push({ item: item, consola: item.c,
                         nombre: typeof item.p === 'string' ? 'PS Plus ' + item.p.charAt(0).toUpperCase() + item.p.slice(1) + ' por ' + nombreDuracion(item.m) : item.n });
    });
    return { resueltos: resueltos, faltan: faltan };
  }

  // Compara lo que hay hoy con lo último que se mostró y junta los avisos. Con purgar (al abrir la lista y al
  // enviar, con el catálogo recién leído) lo que ya no está disponible se saca del pedido y se avisa.
  // Devuelve cuántos avisos nuevos hay.
  function sincronizarPedido(purgar) {
    if (!pedidoListo) return 0;
    var e = estadoPedido(), ahora = {};
    e.resueltos.forEach(function (r) {
      ahora[r.id] = { nombre: r.nombre, consola: r.consola, precio: r.precio, enOferta: !!r.oferta };
    });
    var nuevos = P.cambios(vistoPedido, ahora, purgar ? e.faltan : [], pesos);
    if (purgar && e.faltan.length) {
      pedido = pedido.filter(function (i) { return e.faltan.every(function (f) { return f.item !== i; }); });
      P.guardar(almacen, pedido);
      refrescarIds();
    }
    nuevos.forEach(function (a) { if (avisosPedido.indexOf(a) < 0) avisosPedido.push(a); });
    vistoPedido = ahora;
    pintarPedido();
    return nuevos.length;
  }

  // ----- El botón "Agregar al pedido" -----
  // data-agregar dice qué agrega. En la tarjeta "PS4/PS5" de las ofertas lleva los dos juegos (data-agregar el de PS4
  // y data-agregar-ps5 el de PS5) y al tocarlo pregunta para qué consola. Agregado, lo dice y deja quitarlo.
  // prefijo y nota: solo en la hoja "¿Para qué consola?" ("PS5 · $34.000" y, debajo, "Versión PS4").
  function estadoBoton(clave, clavePs5, nombre, prefijo, nota) {
    var antes = prefijo ? '<span class="opcion"><strong>' + escapar(prefijo) + '</strong>' +
      (nota ? '<small>' + escapar(nota) + '</small>' : '') + '</span>' : '';
    var hecho = '<span class="hecho">' + ICONO_TILDE + 'Agregado</span>';
    if (clavePs5) {
      var cuales = [idsPedido[clave] && 'PS4', idsPedido[clavePs5] && 'PS5'].filter(Boolean);
      return cuales.length
        ? { marcado: true, html: hecho + '<span>para ' + cuales.join(' y ') + '</span>',
            rotulo: nombre + ': agregado al pedido para ' + cuales.join(' y ') + '. Cambiar.' }
        : { marcado: false, html: '<span>Agregar al pedido</span>', rotulo: 'Agregar ' + nombre + ' al pedido' };
    }
    return idsPedido[clave]
      ? { marcado: true, html: antes + hecho + '<span class="quitar">Quitar</span>',
          rotulo: 'Quitar ' + nombre + ' del pedido' }
      : { marcado: false, html: antes + '<span>' + (prefijo ? 'Agregar' : 'Agregar al pedido') + '</span>',
          rotulo: 'Agregar ' + nombre + ' al pedido' };
  }
  function botonAgregar(clave, nombre, clavePs5, prefijo, nota) {
    var e = estadoBoton(clave, clavePs5, nombre, prefijo, nota);
    return '<button class="boton-agregar" type="button" data-agregar="' + escapar(clave) + '"' +
      (clavePs5 ? ' data-agregar-ps5="' + escapar(clavePs5) + '"' : '') +
      (prefijo ? ' data-prefijo="' + escapar(prefijo) + '"' : '') +
      (nota ? ' data-nota="' + escapar(nota) + '"' : '') +
      ' data-nombre="' + escapar(nombre) + '" aria-pressed="' + e.marcado + '" aria-label="' + escapar(e.rotulo) + '">' +
      e.html + '</button>';
  }
  function botonAgregarJuego(j) {
    if (j._ps4 && j._ps5) return botonAgregar(idJuego(j._ps4), j.nombre, idJuego(j._ps5));
    return botonAgregar(idJuego(j), j.nombre + ' para ' + j.consola);
  }
  function pintarBotonesPedido() {
    var botones = document.querySelectorAll('[data-agregar]');
    for (var i = 0; i < botones.length; i++) {
      var b = botones[i];
      var e = estadoBoton(b.getAttribute('data-agregar'), b.getAttribute('data-agregar-ps5'),
        b.getAttribute('data-nombre'), b.getAttribute('data-prefijo'), b.getAttribute('data-nota'));
      if (b.getAttribute('aria-pressed') === String(e.marcado) && b.getAttribute('aria-label') === e.rotulo) continue;
      b.setAttribute('aria-pressed', String(e.marcado));
      b.setAttribute('aria-label', e.rotulo);
      b.innerHTML = e.html;
    }
  }

  // Lo que se guarda de cada cosa: el juego y la consola (y si es la Versión PS4), o el plan, los meses y la consola.
  function itemDe(clave) {
    if (clave.indexOf('p|') === 0) {
      var partes = clave.split('|');
      return { p: partes[1], m: partes[2], c: partes[3] };
    }
    var j = porId[clave];
    return j ? (esRetro(j) ? { n: j.nombre, c: j.consola, v4: true } : { n: j.nombre, c: j.consola }) : null;
  }

  function alternarPedido(clave) {
    if (!pedidoListo) return;
    var esta = -1;
    pedido.forEach(function (i, n) { if (P.id(i, buscador.normalizar) === clave) esta = n; });
    if (esta >= 0) {
      pedido.splice(esta, 1);
    } else {
      var item = itemDe(clave);
      if (!item || !resolver(item)) return;
      // Tope por pedido (P.TOPE): el link de WhatsApp tiene que entrar con margen. El resto, en otro mensaje.
      if (estadoPedido().resueltos.length >= P.TOPE) return abrirPedido(true);
      pedido.push(item);
      pedidoEnviado = false;
    }
    P.guardar(almacen, pedido);
    refrescarIds();
    sincronizarPedido(false);
  }

  // Tarjeta "PS4/PS5": para qué consola. Cada opción dice su precio y si ya está agregada.
  function elegirConsolaPedido(clavePs4, clavePs5, nombre) {
    $('consola-juego').textContent = nombre;
    $('consola-opciones').innerHTML = [clavePs4, clavePs5].map(function (clave) {
      var j = porId[clave];
      if (!j) return '';
      return botonAgregar(clave, nombre + ' para ' + j.consola, null,
        j.consola + ' · ' + pesos(j._precio), esRetro(j) ? RETRO : '');
    }).join('');
    mostrar(hojaConsola);
  }
  hojaConsola.addEventListener('click', function (e) { if (e.target === hojaConsola) ocultar(hojaConsola); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-agregar]');
    if (!b) return;
    var clave = b.getAttribute('data-agregar'), ps5 = b.getAttribute('data-agregar-ps5');
    if (ps5) return elegirConsolaPedido(clave, ps5, b.getAttribute('data-nombre'));
    var desdeLaHoja = hojaConsola.contains(b), estaba = !!idsPedido[clave];
    alternarPedido(clave);
    // La tapa que vuela hasta "Tu pedido" (js/movimiento.js)
    if (!estaba && idsPedido[clave]) document.dispatchEvent(new CustomEvent('mpl:agregado', { detail: { boton: b } }));
    if (desdeLaHoja) ocultar(hojaConsola);
  });

  // ----- La barra y la lista -----
  function pintarPedido() {
    var e = estadoPedido(), n = e.resueltos.length, total = pesos(P.total(e.resueltos));
    barraPedido.hidden = !n;
    document.body.classList.toggle('con-pedido', n > 0);
    if (n) {
      $('pedido-barra-cuenta').textContent = 'Tu pedido (' + n + ')';
      $('pedido-barra-total').textContent = total;
      $('pedido-abrir').setAttribute('aria-label', 'Ver tu pedido: ' + plural(n) + ', total ' + total);
    }
    $('menu-pedido').textContent = n ? plural(n) + ' · ' + total : 'Varios juegos en un solo WhatsApp';
    pintarBotonesPedido();
    if (hojaPedido.open) pintarListaPedido(e);
  }

  function pintarListaPedido(e) {
    var n = e.resueltos.length;
    var avisos = avisosPedido.slice();
    if (errorRelectura) avisos.unshift('No pudimos revisar los precios. Revisá tu conexión y probá de nuevo.');
    if (avisoLargo) avisos.unshift('Tu pedido es demasiado largo para un solo mensaje de WhatsApp. Sacá uno y pedilo en otro mensaje.');
    if (avisoTope) avisos.unshift('No lo agregamos: tu pedido ya tiene ' + P.TOPE + ', el máximo por mensaje. Enviá este pedido y pedí el resto en otro mensaje.');
    else if (n >= P.TOPE && !avisoLargo) avisos.push('Llegaste al máximo de ' + P.TOPE + ' por pedido. Si querés más, enviá este y pedí el resto en otro mensaje.');
    if (pedidoEnviado && n) avisos.push('¿Ya lo enviaste? Vaciá el pedido para armar otro.');
    $('pedido-avisos').innerHTML = avisos.map(function (a) { return '<p class="pedido-aviso">' + escapar(a) + '</p>'; }).join('');
    $('pedido-lista').innerHTML = e.resueltos.map(function (r) {
      var detalle = r.notas.map(function (x) { return '<span>' + escapar(x.charAt(0).toUpperCase() + x.slice(1)) + '</span>'; }).join('');
      if (r.oferta) detalle += etiquetaOferta(r.juego._o) + '<span>hasta el ' + r.oferta.hasta + '</span>';
      return '<li class="pedido-item">' +
        '<div class="pedido-item-texto"><strong>' + escapar(r.nombre) + '</strong>' +
          '<span class="pedido-item-detalle"><span class="etiqueta consola">' + escapar(r.consola) + '</span>' + detalle + '</span></div>' +
        '<span class="pedido-item-precio">' + pesos(r.precio) + '</span>' +
        '<button class="pedido-quitar" type="button" data-quitar="' + escapar(r.id) + '" aria-label="Quitar ' +
          escapar(r.nombre + ' para ' + r.consola) + ' del pedido">' + ICONO_X + '</button>' +
      '</li>';
    }).join('');
    $('pedido-vacio').hidden = n > 0;
    $('pedido-con-juegos').hidden = !n;
    $('pedido-vaciar').hidden = !n;
    $('pedido-total').textContent = pesos(P.total(e.resueltos));
    $('pedido-cuenta').textContent = plural(n);
  }

  // Al abrir la lista se vuelve a leer catalog.json: precios, ofertas y Ref. al día. Lo que cambió se avisa ahí.
  function abrirPedido(porTope) {
    ocultar(hojaConsola);
    avisoTope = porTope === true;
    errorRelectura = false;
    pintarListaPedido(estadoPedido());
    if (!hojaPedido.open) mostrar(hojaPedido);
    cuerpoPedido.scrollTop = 0;
    releerPedido();
  }
  function releerPedido() {
    return recargarCatalogo().then(function () {
      errorRelectura = false;
      return sincronizarPedido(true);
    }, function () {
      errorRelectura = true;
      pintarPedido();
      return -1;
    });
  }
  hojaPedido.addEventListener('close', function () { avisosPedido = []; avisoTope = avisoLargo = errorRelectura = false; });
  hojaPedido.addEventListener('click', function (e) {
    if (e.target === hojaPedido || e.target.closest('[data-cerrar-pedido]')) return ocultar(hojaPedido);
    var quitar = e.target.closest('[data-quitar]');
    if (quitar) { avisoTope = avisoLargo = false; return alternarPedido(quitar.getAttribute('data-quitar')); }
    if (e.target.closest('#pedido-vaciar')) {
      pedido = []; pedidoEnviado = false; avisoTope = avisoLargo = false; avisosPedido = [];
      P.guardar(almacen, pedido);
      refrescarIds();
      sincronizarPedido(false);
    }
  });
  $('pedido-abrir').addEventListener('click', function () { abrirPedido(false); });
  document.addEventListener('mpl:pedido', function () { abrirPedido(false); });      // desde el menú ☰

  // "Enviar pedido": se lee catalog.json otra vez. Si algo cambió o ya no está, queda la lista con el aviso y hay
  // que tocar de nuevo; si está todo igual, se elige con quién hablar y sale un solo WhatsApp.
  botonEnviar.addEventListener('click', function () {
    if (botonEnviar.disabled) return;
    botonEnviar.disabled = true;
    avisoLargo = false;
    $('pedido-enviar-texto').textContent = 'Revisando precios…';
    releerPedido().then(function (nuevos) {
      botonEnviar.disabled = false;
      $('pedido-enviar-texto').textContent = 'Enviar pedido';
      if (!hojaPedido.open) return;                                       // cerraron la lista mientras se revisaba
      var e = estadoPedido(), n = e.resueltos.length;
      if (nuevos !== 0 || !n) { cuerpoPedido.scrollTop = 0; return; }      // los avisos están arriba de todo
      var texto = P.mensaje(e.resueltos, pesos, demoraLarga);
      // Red de seguridad: con el tope de P.TOPE el link siempre entra (lo controla pruebas/test_pedido.js de
      // mpl-precios), pero si alguna vez no entrara se avisa en vez de mandar un mensaje cortado.
      var largo = Math.max.apply(null, Object.keys(CONTACTOS).map(function (c) {
        return P.largoLink(CONTACTOS[c].numero, '¡Hola ' + CONTACTOS[c].nombre + '! ' + texto);
      }));
      if (largo > P.LARGO_MAXIMO_LINK) { avisoLargo = true; pintarListaPedido(e); cuerpoPedido.scrollTop = 0; return; }
      ocultar(hojaPedido);
      abrirHoja(texto, 'Tu pedido: ' + plural(n) + ' · ' + pesos(P.total(e.resueltos)), function () { pedidoEnviado = true; });
    });
  });

  // Vuelve a leer catalog.json. Si es el mismo de antes, solo se revisa qué ofertas siguen vigentes; si cambió,
  // se repinta todo con los precios nuevos (sin perder cuántos juegos se estaban viendo).
  var catalogoActualizado = null, recarga = null, psPlusTextos = null;
  function recargarCatalogo() {
    if (recarga) return recarga;
    var soltar = function () { recarga = null; };
    recarga = fetch('/catalog.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (datos) {
        if (!datos || !Array.isArray(datos.juegos) || !datos.juegos.length) throw new Error('catálogo vacío');
        if ((datos.actualizado || null) === catalogoActualizado) { refrescarOfertas(); pintarPagina(); return; }
        aplicarCatalogo(datos);
        var meses = mesesPs, consola = consolaPs;
        prepararPsPlus(datos.ps_plus, psPlusTextos);
        if (psPlus) { mesesPs = meses; if (psPlus.consolas.indexOf(consola) >= 0) consolaPs = consola; }
        pintarDestacado(destacadoCfg);
        pintarPagina();
        var veia = mostrados;
        pintar(true);
        while (mostrados < veia && mostrados < lista.length) pintar(false);
      });
    recarga.then(soltar, soltar);
    return recarga;
  }

  // Lo que se toma de catalog.json, la primera vez y cada vez que se vuelve a leer.
  function aplicarCatalogo(datos) {
    todos = datos.juegos || [];
    catalogoActualizado = datos.actualizado || null;
    conCuotas = datos.mostrar_cuotas === true;
    demoraLarga = typeof datos.demora_sin_stock === 'string' ? datos.demora_sin_stock : '';
    refrescarOfertas();
    pintarAclaracion();
    var texto = textoActualizado(datos.actualizado);
    if (texto) $('actualizado').textContent = texto;
  }

  // Pie: "Precios actualizados el 24/11 a las 19:18." Siempre en hora de Argentina, aunque el celular esté en otra
  // zona. "actualizado" viene de catalog.json ("2026-11-24T19:18-03:00") y cambia con cada publicación del bot,
  // también con la liviana que corre al editar el stock.
  function textoActualizado(actualizado) {
    if (!actualizado) return '';
    var f = new Date(actualizado);
    if (isNaN(f.getTime())) return '';
    var partes = {};
    try {
      new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit',
                                         hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(f).forEach(function (p) { partes[p.type] = p.value; });
    } catch (e) {
      partes = {};
    }
    if (!partes.day || !partes.hour) {
      // Navegador sin zonas horarias: Argentina es UTC-3 todo el año.
      var a = new Date(f.getTime() - 3 * 3600 * 1000);
      var dos = function (n) { return (n < 10 ? '0' : '') + n; };
      partes = { day: dos(a.getUTCDate()), month: dos(a.getUTCMonth() + 1), hour: dos(a.getUTCHours()),
                 minute: dos(a.getUTCMinutes()) };
    }
    var d2 = function (v) { return ('0' + v).slice(-2); };      // algunos navegadores dan "1" en vez de "01"
    return 'Precios actualizados el ' + d2(partes.day) + '/' + d2(partes.month) + ' a las ' + d2(partes.hour) + ':' +
      d2(partes.minute) + '.';
  }

  // ---------- Barra fija: sombra solo cuando ya quedó pegada arriba ----------
  var barra = $('barra');
  if ('IntersectionObserver' in window) {
    var marca = document.createElement('div');
    barra.parentNode.insertBefore(marca, barra);
    new IntersectionObserver(function (e) {
      barra.classList.toggle('pegada', !e[0].isIntersecting);
    }).observe(marca);
  }

  // ---------- Carga ----------

  function esqueleto() {
    var html = '';
    for (var i = 0; i < 4; i++) html += '<li class="juego cargando" aria-hidden="true"><div class="tapa"></div><div class="datos"></div></li>';
    grilla.innerHTML = html;
  }

  if (enPortada) esqueleto();
  // Los datos del buscador y del destacado hacen falta solo en la portada.
  function soloPortada(archivo, defecto, opciones) {
    if (!enPortada) return Promise.resolve(defecto);
    return fetch(archivo, opciones).then(function (r) { return r.ok ? r.json() : defecto; }).catch(function () { return defecto; });
  }
  Promise.all([
    fetch('/catalog.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw r; return r.json(); }),
    soloPortada('/sinonimos.json', {}),
    soloPortada('/sagas.json', {}),
    soloPortada('/destacado.json', null, { cache: 'no-cache' }),
    fetch('/psplus.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
    soloPortada('/generos.json', {}),
    fetch('/promos.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
  ]).then(function (datos) {
    sinonimos = datos[1]; sagas = datos[2]; generos = datos[5] || {}; promos = datos[6] || {};
    aplicarCatalogo(datos[0]);
    avisarCatalogo(datos[0]);
    // Sin populares en el catálogo (el bot todavía no los armó) el botón no se muestra y se abre en Todos.
    if (enPortada && !juegos.some(function (j) { return j.popular; })) {
      document.querySelector('[data-consola="populares"]').hidden = true;
      document.querySelector('.consolas').classList.add('sin-populares');
      estado.consola = '';
      botonesConsola.forEach(function (o) { o.setAttribute('aria-pressed', String(o.getAttribute('data-consola') === '')); });
    }
    pintarDestacado(datos[3]);
    psPlusTextos = datos[4];
    prepararPsPlus(datos[0].ps_plus, datos[4]);
    // El pedido guardado (qué juego y qué consola) se arma con los precios de hoy.
    pedidoListo = true;
    refrescarIds();
    sincronizarPedido(false);
    // Un link a la página con #ps-plus (por ejemplo, desde Instagram) abre directo los planes.
    if (!enPortada) return pintarPagina();
    if (psPlus && location.hash === '#ps-plus') { consolaInicialPs(estado.consola); elegirConsola('psplus'); }
    else leerDireccion();
    portadaLista = true;
    pintar(true);
    volverAlLugar();
    irAlAncla();
    window.addEventListener('hashchange', function () {
      if (psPlus && location.hash === '#ps-plus' && estado.consola !== 'psplus') {
        consolaInicialPs(estado.consola); elegirConsola('psplus'); pintar(true);
      }
    });
  }).catch(function (error) {
    if (window.console) console.error(error);
    if (!enPortada) return avisarCatalogo({});          // la página ya trae todo escrito
    destacado.hidden = true;
    grilla.innerHTML = '';
    conteo.textContent = '';
    errorCaja.hidden = false;
    avisarCatalogo({});
  });

  // Desde otra página, el menú ☰ llega con "/#preguntas" o "/#resenas": esas secciones se arman recién con el catálogo.
  var anclaInicial = location.hash;          // se lee antes de anotar la dirección, que la borra
  function irAlAncla() {
    if (!/^#(preguntas|resenas)$/.test(anclaInicial)) return;
    var seccion = document.getElementById(anclaInicial.slice(1));
    setTimeout(function () { if (seccion && !seccion.hidden) seccion.scrollIntoView({ block: 'start' }); }, 350);
  }

  // Preguntas frecuentes y pie (js/preguntas.js) esperan el catálogo para los horarios y la demora de entrega.
  var catalogoAvisado = false;
  function avisarCatalogo(catalogo) {
    if (catalogoAvisado) return;
    catalogoAvisado = true;
    document.dispatchEvent(new CustomEvent('mpl:catalogo', { detail: catalogo }));
  }
})();
