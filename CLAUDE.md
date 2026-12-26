# mpljuegosdigitales.github.io — reglas del proyecto

Tienda pública de MPL Juegos Digitales en GitHub Pages (https://mpljuegosdigitales.com; el dominio lo define el
archivo `CNAME` de la raíz: no borrarlo, moverlo ni editarlo).
Organización MPLjuegosdigitales; trabajan dos socios: @MateoCipres y @LucaAlonso0.

**Para retomar:** el estado y lo que sigue están en `PENDIENTES.md` del repo privado **mpl-precios** (nunca acá).

## Git

- Antes de empezar: `git checkout main && git pull`. **El bot de mpl-precios sube `catalog.json` e
  `img/j/` a main todos los días**: sin el pull, tu rama queda vieja.
- Cada cambio en su propia rama, con PR a main. No pushear directo a main (solo el bot) ni unir un PR
  sin el OK del socio que lo pidió.
- No editar a mano `catalog.json`, `capturas.json` ni `img/j/`: los pisa el bot. Los precios se cambian en la
  planilla; las fotos de la ficha de un juego, pegando el link de la PS Store en la columna M de Catálogo.
  Para probar con datos de mentira (por ejemplo, ofertas o precios de PS Plus), usar una copia aparte en una
  carpeta temporal.
- Si un cambio toca la web y el bot: unir primero la web y después el bot.
- Commits y PRs **sin `Co-Authored-By` ni ninguna atribución a Claude** (ni "Generated with Claude Code").

## Contenido

- Este repo es público: nunca costo, ID ni nombre o links del proveedor, ni ninguna clave.
- La clave de Google vive solo como secret de mpl-precios, nunca acá.
- La planilla JUEGOS DIGITALES se maneja desde mpl-precios, y solo sus pestañas Catálogo, Juegos propios, Ofertas y
  Referencias.
- Pedidos de juegos: el WhatsApp termina con una línea "Ref. X" que dice de dónde sale el precio: "Ref. O7" (oferta
  del Issue #7; el código viene en cada oferta de catalog.json, `ref`), "Ref. S" (copia de nuestro stock, `ref` del
  juego). Con el precio normal no va la línea. El código nunca nombra ni identifica al proveedor: qué es cada uno lo
  dice la pestaña Referencias de la planilla (privada).
- Pedido de varios juegos (`js/pedido.js` y la sección "Pedido" de `js/tienda.js`): botón "Agregar al pedido" en cada
  tarjeta, ficha, edición del destacado y plan de PS Plus; con algo agregado aparece abajo la barra "Tu pedido (3) ·
  $X", que abre la lista (quitar, total, "Enviar pedido", "Vaciar pedido"). Sale **un solo WhatsApp**:
  "¡Hola Mateo! Quiero pedir:" + una línea numerada por cosa ("ASTRO BOT para PS5: $51.500 (precio de oferta válido
  hasta el 18/11). Ref. O8"; reserva: "(reserva, sale el 19/11/2026)"; "(Versión PS4)" cuando corresponde) + "Total:
  $X" + "Juegos en cuenta primaria. Efectivo o transferencia.".
  - **En el navegador se guarda solo qué juego y qué consola (o plan, meses y consola), nunca el precio.** Precio,
    oferta y Ref. se leen de catalog.json al abrir la lista y otra vez al enviar; si algo cambió o ya no está, se
    avisa en la lista y no se envía hasta el toque siguiente. Sin conexión, tampoco se envía.
  - Tope de 8 por pedido (juegos y PS Plus cuentan igual); al llegar, se avisa que el resto va en otro mensaje. Es
    para que el link de WhatsApp no pase de 2.000 caracteres.
  - "Cuenta primaria" se dice solo de los juegos: con solo PS Plus no va. Lo guardado de una consola que no vendemos
    se descarta solo (`limpiar`).
  - La tarjeta "PS4/PS5" de las ofertas pregunta para qué consola antes de agregar.
  - Si cambia el mensaje, el tope o lo que se guarda: `node pruebas/test_pedido.js ../mpljuegosdigitales.github.io`
    desde mpl-precios (controla también que el link entre con los nombres más largos del catálogo).
- Las ofertas se cargan desde un Issue de mpl-precios (privado). Nada de ofertas se abre en este repo.
- Precios y ofertas los calcula el bot; la web solo elige, en el momento y con la hora de Argentina, la oferta
  vigente más barata de `ofertas` y, cuando vencen todas, vuelve a `contado`. Sin cuotas mientras
  `catalog.json` traiga `mostrar_cuotas: false`.
- `luego` (`{desde, contado}`, en un juego o un plan de PS Plus): a esa hora su precio normal pasa solo a ese contado, y también el tachado de
  sus ofertas. Lo pone el bot cuando ya se sabe que el precio va a cambiar.
- `precio_normal: true` (en una entrada de `ofertas`): el juego está en la promoción pero hoy sale menos que su oferta. Lleva
  la etiqueta, la fecha y su precio de hoy, sin tachado ni Ref.; si tiene `demora`, se avisa.
- `audio_oferta: true`: el audio es el de las cuentas de la oferta; cuando vence, la ficha deja de mostrarlo.
- Etiqueta "Necesita casco VR" (la pone el bot): va en la tarjeta, la ficha lo explica y el WhatsApp lo dice.
- `demora: true` (en un juego o en un plan de PS Plus): no tiene entrega inmediata. La ficha, el plan y el destacado dicen
  "La entrega de este juego demora más: puede tardar hasta 24 horas." y el WhatsApp, "Ya vi que la entrega demora más
  (hasta 24 horas)."; en un pedido de varios, "(demora más)" en esa línea y una sola aclaración al final. El tiempo es
  `demora_sin_stock` de config.json de mpl-precios (llega en catalog.json). Con una oferta o una preventa no va.
- Un juego que hoy no podemos vender no está en catalog.json: vuelve solo, con su carátula (las de `img/j/` no se borran).
- Para ver la web en el celular sin publicar: `python -m http.server 8765 --bind 0.0.0.0` en la carpeta y abrir
  `http://<IP de la compu>:8765` (misma red).

## Páginas que se arman solas (`herramientas/armar.py`)

- `/juegos/<nombre>/` (una por juego, con PS4 y PS5 juntos; `#ps4` o `#ps5` abre esa consola), `/juegos/`, `/ps5/`,
  `/ps4/`, `/ps-plus/`, `404.html`, `sitemap.xml`, `img/v/` (la imagen al compartir un link) y
  `herramientas/conocidos.json`: **no se editan a mano**. Las arma GitHub (`.github/workflows/paginas.yml`) cada vez que
  el bot sube el catálogo y una vez por día; para verlas antes, `python3 herramientas/armar.py`.
- El encabezado, el buscador, el pie, el menú y las hojas de esas páginas salen de `index.html`: un cambio ahí llega
  solo a todas. Por eso `index.html` usa rutas desde la raíz (`/css/…`, `/js/…`).
- `js/tienda.js` corre en todas: `<body data-pagina>` dice cuál es ("juego", "lista" o "psplus"; sin nada, la portada).
  El precio escrito en la página es el del día en que se armó; al abrirla se pone al día con catalog.json.
- La dirección de un juego sale de su nombre (`slug` en `js/enlaces.js` y en `armar.py`: **la misma regla en los dos**).
  Si cambia el nombre en el catálogo, cambia la dirección y Google empieza de cero con ese juego: evitarlo.
- Un juego que sale del catálogo conserva su página ("Hoy no está en el catálogo", con Consultar) y sale del mapa del
  sitio; cuando vuelve, sigue en la misma dirección.
- Nada inventado tampoco para Google: los datos estructurados llevan solo precio, disponibilidad y descripción
  nuestros; nunca estrellas ni reseñas que no estén en la página.
- La portada anota lo elegido en la dirección (`/?ver=ps5&genero=Terror`, `/?buscar=gta`, `/?ver=ofertas`): sirve para
  compartir una lista filtrada, y al volver de un juego la lista está donde se la dejó.

## Movimiento (`js/movimiento.js` y "Movimiento" en css/tienda.css, pedido de Mateo del 26/12)

- Solo `transform` y `opacity`, menos de medio segundo, y nada que haga falta para comprar: si falla, la página anda
  igual. Con "reducir movimiento" no se mueve nada.

## Diseño

- Prioridad: celular (360-430 px de ancho) primero; después tablet y compu.
- Paleta: #E5AFFB (lila claro), #975AB7 (violeta), #4F1964 (violeta oscuro). Ningún otro color salvo
  neutros para texto cuando haga falta contraste.
- Única excepción: el acento de ofertas `--oferta` (en css/tienda.css), solo para la etiqueta de la promoción,
  el botón de la sección y su aviso, y para el recuadro "Importante, leelo antes de empezar" de /instalar (pedido de
  Mateo, Parte S). No usarlo para nada más.
- Temas de promoción (`promos.json`, pedido de Mateo del 01/12): una promoción con `"tema"` viste el botón de la
  sección, su etiqueta y el encabezado con sus colores. Hoy solo `"Especial Navidad": {"tema": "navidad"}` (rojo
  `--navidad-rojo`, verde `--navidad-verde`, dorado `--navidad-dorado`, guirnalda y copos en CSS). Se ve solo mientras
  haya ofertas vigentes de esa promoción: al vencer, la sección vuelve a la de siempre o desaparece. Esos colores y
  adornos no se usan para nada más.
- Logo `LOGO_MPL_sin_fondo.png`: nunca modificarlo, recortarlo ni cambiarle colores.
- Ícono de la web (el que muestran Google y la pestaña): `favicon.ico` en la raíz (16, 32 y 48 px),
  `img/favicon-192.png` y `img/apple-touch-icon.png` (180 px), sobre #2A0E36, el fondo de `img/vista-previa.png`.
  En 48, 180 y 192 px son las letras "MPL" del logo, sin "JUEGOS DIGITALES" (en ese tamaño no se lee); en
  16 y 32 px (la pestaña del navegador), solo la "M" con forma de joystick. **Esta excepción es solo para el favicon:** en cualquier otro uso el
  logo sigue yendo entero, sin recortar ni modificar, y `LOGO_MPL_sin_fondo.png` no se toca. Google pide que el
  ícono sea cuadrado, de un múltiplo de 48 px y que `robots.txt` no lo bloquee. El bot no los toca (solo sube
  catalog.json, capturas.json, `img/j` e `img/f`).
- Nada de decoraciones ni motivos que no se hayan pedido. Todo lo tocable de al menos 44 px de alto.
- Preguntas frecuentes: al final de la portada (después de la lista o de PS Plus), desplegables, en el orden de
  `preguntas.json`; en la web se ven solo las de estado "confirmada" (las "a confirmar" son borradores, con PENDIENTE
  o PROPUESTA). {demora}, {demora_larga}, {horarios} y {presencial} salen de config.json de mpl-precios (llegan en catalog.json),
  igual que los del pie: si cambian ahí, cambian solos en los dos lugares. Nunca inventar condiciones (garantía,
  devoluciones, cambio de consola, pedidos fuera de horario): quedan "a confirmar" hasta que las definan los socios.
- Pie: horarios de atención, tiempo de entrega, atención presencial, botón Consultar (el mismo menú de Mateo y Luca),
  las listas (`/ps5/`, `/ps4/`, `/ps-plus/`, `/juegos/`) e Instagram.
- No prometer "con o sin internet": depende del juego (lo explica la pregunta frecuente).
- Las respuestas pueden tener párrafos, listas (`{"lista": [...]}`) y pasos numerados (`{"pasos": [...]}`). Los nombres
  de los menús de la consola van exactos y entre comillas. Los pasos publicados (usuario descargador, candado) son de
  PS5 y lo dicen; los de PS4 no se publican hasta que los pasen los socios.
- Género: botón en la línea del orden (no en la barra fija) que abre una hoja desde abajo con los géneros de
  `generos.json` y cuántos juegos hay de cada uno. Se combina con Todos, PS4, PS5, Ofertas y la búsqueda; elegir un
  género en Populares pasa a Todos. El buscador entiende los géneros ("terror", "rpg", "metroid": palabras de
  `"buscar"` en generos.json y sinonimos.json). Los juegos sin género siguen en Todos y en la búsqueda.
- Fotos de la página del juego (capturas.json, lo escribe el bot): la carátula arriba y las fotos en una tira, un punto
  por cada una (nada de "1 / 6"); tocar una la abre a pantalla completa; una foto que no carga se saca sin dejar
  hueco. Populares hasta 5 fotos, el resto hasta 3; sin fotos, solo la carátula. Salen de Steam o la PS Store; las
  propias solo llenan huecos, revisadas una por una (sin logos, marcas de agua ni textos de tienda), y se
  guardan en `img/f/` con nombre neutro (las sube el bot; no tocarlas a mano). Se bajan recién al bajar hasta ellas.
  El repo no puede pasar de 600 MB.
- Peso en la ficha: el de la ficha o el de `pesos.json`; el estimado se ve "~X GB (aproximado)". Cada entrada de
  pesos.json lleva su fuente (PS Store, editorial, PlayStation Blog o, si es estimado, la página en que se basa);
  nunca links del proveedor.
- Orden de la portada: encabezado → banners → buscador y filtros (fijos al bajar) → destacado (GTA 6) → lista →
  preguntas frecuentes → reseñas → pie.
- Reseñas de Google (`js/resenas.js`): sección "Lo que dicen nuestros clientes" al final de la portada, justo arriba
  del pie (el renglón "Reseñas" del menú ☰ lleva ahí). Muestra **todas** las reseñas completas de `resenas.json` (sin
  filtrar por estrellas), de la más nueva a la más vieja, en tarjetas que se deslizan con el dedo (estrellas, texto
  cortado en 4 líneas con "Ver más", nombre, fecha e ícono chico de Google en un solo color, aprobado). Arriba,
  promedio y cantidad ("★ 4,9 · 12 reseñas en Google"); abajo, solo "Ver todas en Google" (link de config.json de
  mpl-precios, `resenas_google.ver_todas`, llega en catalog.json; sin link, no se ve). Cada reseña lleva nombre,
  estrellas (1 a 5), texto (puede ir vacío), fecha (dd/mm/aaaa) y `link` de Google Maps (maps.app.goo.gl,
  goo.gl/maps, google.com/maps o maps.google.com, https); a la que le falte algo no se la muestra ni se la cuenta.
  **La web no pide reseñas** (nada de "Dejanos tu reseña": los socios mandan el link por WhatsApp). Con el archivo
  vacío no se ve nada de reseñas. `resenas.json` lo cargan los socios a mano copiando de Google (cómo, en el README);
  **nunca inventar reseñas, ni de ejemplo** (para probar, una copia en una carpeta temporal). El bot no lo toca.
- Banners: imágenes hechas por los socios (en `img/banner/`), **nunca modificadas ni recortadas**; solo se pasan a
  webp livianas, en dos tamaños cada una. `<picture>`: menos de 900 px de ancho, la de celular (1080×900); desde
  900 px, la de compu (1920×409). En un iPhone de 390×844 el banner (con los puntitos) no pasa del 45 % del alto,
  así el buscador se ve en la primera pantalla. Carrusel (`js/banner.js`): pasa solo cada 6 s, se desliza con el
  dedo, puntitos debajo de la imagen, se pausa al tocarlo; con "reducir movimiento" no pasa solo; con uno solo
  visible, sin carrusel ni puntitos. Imágenes, texto alternativo, destino al tocarlo y hasta cuándo se ve cada uno
  (`mostrar_hasta`, hora de Argentina) se cambian en `banner.json`, no en el código. `mostrar_desde` hace que un
  banner aparezca recién ese minuto: el de lanzamiento releva al de preventa (uno hasta "18/11/2026 23:59", el otro
  desde "19/11/2026 00:00") sin que se vean los dos ni ninguno. El bot no toca `banner.json` ni `img/banner/`.
- Preventas: la etiqueta "Preventa dd/mm/aaaa" la pone el bot mientras la tenga la tienda. La web deja de tratarla
  como preventa desde las 00:00 (Argentina) de ese día, aunque catalog.json la siga trayendo: se va la etiqueta, el
  destacado dice "Ya disponible" con `texto_disponible` de destacado.json, el botón pasa a "Pedir" y los mensajes
  de WhatsApp no dicen "reservar" ni "reserva".
- Navegación: menú ☰ al lado del buscador, en la misma fila (la barra fija no crece; en pantallas de menos de 390 px
  el buscador dice solo "Buscá tu juego"). Abre una lista desde abajo con Tu pedido, Todos los juegos, PS Plus, Preguntas frecuentes,
  Horarios y atención y Consultar (`js/menu.js`). **Toda sección nueva se suma a ese menú, nunca a la barra fija.**
  La barra "Tu pedido" es lo único fijo abajo: se ve solo con algo agregado, la página le deja el lugar libre
  (`body.con-pedido`) y el menú y las hojas se abren por encima.
- PS Plus: botón "PS Plus" al final de la fila de filtros; elegido, la sección de planes reemplaza a la lista
  (buscando, vuelve la lista). También se abre con un link a `#ps-plus`. Los textos (para quién es, qué incluye)
  se cambian en `psplus.json`; los precios los pone el bot en catalog.json (`ps_plus`). Si falta un precio, no se
  ven ni el botón ni la sección. Colores de los planes: Essential lila, Extra violeta, Deluxe violeta oscuro.
  Cada consola tiene su precio: selector PS4 / PS5 al lado del de 1 / 3 / 12 meses; arranca en la consola elegida
  en los filtros (si no, PS5). Una consola sin todos sus precios no aparece en el selector; sin ninguna, no hay
  sección. Mensaje (con el saludo de siempre): "¡Hola Mateo! Quiero PS Plus Extra por 12 meses para PS5. Efectivo
  o transferencia: $147.999." El ahorro de 3 y 12 meses se calcula con el precio mensual de la misma consola.
- Guías de instalación (`instalar.html`, `js/instalar.js`, archivos en `guias/`): página /instalar que se manda por
  WhatsApp después de la venta ("mpljuegosdigitales.com/instalar#ps5" o "#ps4"; sin #, PS5). **No va en el menú ni en
  la portada, lleva `noindex` y no está en el sitemap.** Pestañas PS5 / PS4; en cada una, el recuadro "Importante"
  (amarillo), el video (`preload="none"`: no se baja hasta tocar play) y los pasos numerados; al final, "¿Te
  trabaste?" con WhatsApp (el menú de Mateo y Luca) e Instagram; su horario sale de config.json de mpl-precios
  (`horarios_atencion`, llega en catalog.json), como el del pie, nunca fijo. **Los textos son los aprobados de
  `Desktop\MPL\guias\guias.md`, palabra por palabra (salvo el horario), y los videos y portadas van tal cual** (sin recomprimir ni
  recortar): no cambiarlos sin que los aprueben los socios. Videos de menos de 50 MB cada uno. El bot no toca
  `instalar.html` ni `guias/`.
- Menú de WhatsApp de Mateo y Luca: `js/contacto.js` (los números están solo ahí); lo usan la tienda y /instalar.
