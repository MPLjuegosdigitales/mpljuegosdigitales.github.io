#!/usr/bin/env python3
"""Arma las páginas que ve Google (y que se comparten por WhatsApp), a partir del catálogo que publica el bot:

  /juegos/<nombre>/   una por juego (PS4 y PS5 juntos), con descripción, fotos, datos y precio del día
  /juegos/            todos, de la A a la Z
  /ps5/ y /ps4/       los de cada consola
  /ps-plus/           los planes
  /404.html           lo que no existe; un juego sin página va al buscador
  /sitemap.xml        el mapa del sitio
  img/v/*.jpg         la imagen que sale al compartir el link de un juego

Uso:  python3 herramientas/armar.py          (desde la raíz del repo; necesita Pillow para img/v)

Lo corre solo GitHub (.github/workflows/paginas.yml) cada vez que el bot sube el catálogo y una vez por día. No editar
a mano lo que genera: se cambia acá. El encabezado, el pie, el menú y las hojas salen de index.html: un cambio ahí
llega solo a todas las páginas. Los precios, además, los pone al día js/tienda.js apenas se abre la página.

Un juego que deja de estar en el catálogo conserva su página ("hoy no está, consultanos"): así no pierde el lugar en
Google y, cuando vuelve, sigue en la misma dirección. Los que ya tuvieron página están en herramientas/conocidos.json.
"""
import datetime, html, json, pathlib, re, sys, unicodedata

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SITIO = "https://mpljuegosdigitales.com"
ARG = datetime.timezone(datetime.timedelta(hours=-3))
AHORA = datetime.datetime.now(ARG)
FOTOS, FOTOS_POPULAR, PARECIDOS = 3, 5, 8
RETRO, CASCO = "Versión PS4", "Necesita casco VR"
# Las preguntas de preguntas.json que se repiten en la página de cada juego (solo si están "confirmada")
DUDAS = ["¿Qué es una cuenta primaria?", "¿Cuánto tarda la entrega?", "¿Cómo puedo pagar?", "¿Cómo se instala el juego?",
         "¿Los juegos tienen garantía?"]

e = lambda s: html.escape(str(s), quote=True)
leer = lambda n: json.loads((RAIZ / n).read_text(encoding="utf-8"))


def sin_tildes(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if not 0x300 <= ord(c) <= 0x36F)


def normalizar(s):
    """La misma regla que normalizar() de js/buscar.js: con ella se cruzan descripciones.json y capturas.json."""
    return re.sub(r"[^a-z0-9ñ]+", " ", sin_tildes(str(s or "").lower())).strip()


def slug(nombre):
    """La misma regla que js/enlaces.js."""
    s = re.sub(r"['’‘´`]", "", str(nombre).lower())
    return re.sub(r"[^a-z0-9]+", "-", sin_tildes(s)).strip("-")


def pesos(n):
    return "$" + f"{round(n):,}".replace(",", ".")


def fecha(iso):
    return datetime.datetime.fromisoformat(iso)


def y(lista):
    return lista[0] if len(lista) == 1 else ", ".join(lista[:-1]) + " y " + lista[-1]


def en_script(datos):
    """JSON para ir adentro de un <script>: un "</script>" en un texto no lo puede cortar."""
    return json.dumps(datos, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def recortar(texto, largo):
    texto = " ".join(texto.split())
    if len(texto) <= largo:
        return texto
    return texto[: largo - 1].rsplit(" ", 1)[0].rstrip(",;:.") + "…"


# ---------- Precio del momento: lo mismo que refrescarOfertas() de js/tienda.js ----------
def ponerse_al_dia(j):
    luego = j.get("luego")
    if luego and luego.get("contado", 0) > 0 and fecha(luego["desde"]) < AHORA:
        antes = j["contado"]
        j["contado"] = luego["contado"]
        for o in j.get("ofertas", []):
            if o.get("anterior") == antes:
                o["anterior"] = j["contado"]
        del j["luego"]
    vigentes = [o for o in j.get("ofertas", []) if o.get("contado", 0) > 0 and fecha(o["hasta"]) >= AHORA]
    j["_o"] = min(vigentes, key=lambda o: (o["contado"], -fecha(o["hasta"]).timestamp())) if vigentes else None
    j["_precio"] = j["_o"]["contado"] if j["_o"] else j["contado"]
    return j


def preventa(j):
    for t in j.get("etiquetas", []):
        m = re.match(r"preventa\s*(\d{1,2})/(\d{1,2})/(\d{4})$", t, re.I)
        if m:
            dia = datetime.datetime(int(m[3]), int(m[2]), int(m[1]), tzinfo=ARG)
            return dia if dia > AHORA else None
    return None


# ---------- Datos ----------
class Tienda:
    def __init__(s):
        s.cat = leer("catalog.json")
        s.juegos = [j for j in map(ponerse_al_dia, s.cat["juegos"]) if not j.get("solo_oferta") or j["_o"]]
        s.textos = {}
        for d in leer("descripciones.json")["juegos"].values():
            for nombre, ed in (d.get("ediciones") or {}).items():
                ed = ed or []
                s.textos[normalizar(nombre)] = dict(
                    sinopsis=d.get("sinopsis", ""), incluye=ed if isinstance(ed, list) else ed.get("incluye", []),
                    nota="" if isinstance(ed, list) else ed.get("nota", ""))
        s.capturas = leer("capturas.json")
        s.sagas = [(normalizar(t), n) for n, lineas in leer("sagas.json").items() if n != "_comentario"
                   for l in lineas for t in ([l] if isinstance(l, str) else l)]
        s.preguntas = {p["pregunta"]: p for p in leer("preguntas.json")["preguntas"] if p.get("estado") == "confirmada"}
        s.datos = dict(demora=s.cat.get("demora_entrega"), demora_larga=s.cat.get("demora_sin_stock"),
                       horarios=s.cat.get("horarios_atencion"), presencial=s.cat.get("atencion_presencial"))
        s.generos = leer("generos.json").get("lista", [])
        s.fichas = s.agrupar()

    def agrupar(s):
        """Una ficha por juego: {slug, nombre, consolas: {"PS5": juego, "PS4": juego}, ...}"""
        fichas = {}
        for j in s.juegos:
            f = fichas.setdefault(slug(j["nombre"]), dict(slug=slug(j["nombre"]), nombre=j["nombre"], consolas={}))
            if j["consola"] in f["consolas"]:
                print(f"AVISO: dos juegos comparten la página {f['slug']} en {j['consola']}: {j['nombre']}")
                continue
            f["consolas"][j["consola"]] = j
        for f in fichas.values():
            f["orden"] = sorted(f["consolas"], reverse=True)          # PS5 primero
            juegos = [f["consolas"][c] for c in f["orden"]]
            f["juego"] = juegos[0]
            f["generos"] = list(dict.fromkeys(g for j in juegos for g in j.get("generos", [])))
            f["popular"] = min((j["popular"] for j in juegos if j.get("popular")), default=None)
            f["precio"] = min(j["_precio"] for j in juegos)
            f["disponible"] = True
        s.recordar(fichas)
        for f in fichas.values():
            clave = normalizar(f["nombre"])
            f["texto"] = s.textos.get(clave, {})
            f["fotos"] = s.fotos(clave, f["popular"])
            f["saga"] = next((n for t, n in sorted(s.sagas, key=lambda x: -len(x[0])) if f" {t} " in f" {clave} "), None)
        return fichas

    def recordar(s, fichas):
        archivo = RAIZ / "herramientas/conocidos.json"
        conocidos = json.loads(archivo.read_text(encoding="utf-8")) if archivo.exists() else {}
        for k, f in fichas.items():
            conocidos[k] = dict(nombre=f["nombre"], consolas=f["orden"], imagen=f["juego"].get("imagen", ""), generos=f["generos"])
        escribir("herramientas/conocidos.json", "{\n" + ",\n".join(
            f" {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in sorted(conocidos.items())) + "\n}\n")
        for k, v in conocidos.items():
            if k not in fichas:
                fichas[k] = dict(slug=k, nombre=v["nombre"], consolas={}, orden=v["consolas"], generos=v["generos"], popular=None,
                                 precio=None, disponible=False, juego=dict(imagen=v["imagen"], nombre=v["nombre"]))

    def fotos(s, clave, popular):
        c = s.capturas["juegos"].get(clave) or {}
        if c.get("s") and c.get("f"):
            r = [f"{s.capturas['steam']}{c['s']}/{x}" for x in c["f"]]
        elif c.get("p"):
            r = [f"{s.capturas['ps']}{x}?w=640" for x in c["p"]]
        else:
            r = ["/" + x for x in c.get("a", [])]
        return r[: FOTOS_POPULAR if popular else FOTOS]

    def disponibles(s, consola=None):
        r = [f for f in s.fichas.values() if f["disponible"] and (not consola or consola in f["consolas"])]
        return sorted(r, key=lambda f: normalizar(f["nombre"]))

    def parecidos(s, f):
        """De la misma saga primero; después, los que comparten más géneros. Entre iguales, los más pedidos."""
        def puntaje(o):
            return (100 if f["saga"] and o["saga"] == f["saga"] else 0) + 10 * len(set(f["generos"]) & set(o["generos"])) \
                + 4 * bool(set(f["orden"]) & set(o["orden"])) + (8 - o["popular"] / 6 if o["popular"] else 0)
        otros = [o for o in s.disponibles() if o is not f and (o["saga"] and o["saga"] == f["saga"] or set(f["generos"]) & set(o["generos"]))]
        return sorted(otros, key=lambda o: (-puntaje(o), o["slug"]))[:PARECIDOS]


# ---------- Piezas de index.html ----------
class Molde:
    """El encabezado, el pie, el menú y las hojas, tal como están en index.html."""
    def __init__(s, t):
        s.t, s.h = t, (RAIZ / "index.html").read_text(encoding="utf-8")
        s.encabezado = s.trozo(r'<header class="encabezado">.*?</header>')
        s.fila = s.trozo(r'<div class="barra-fila">.*?</form>\s*<button.*?</button>\s*</div>')
        s.pie = s.trozo(r'<footer class="pie">.*?</footer>')
        for clave, texto in (("horarios", "{horarios}"), ("presencial", "{presencial}"),
                             ("entrega", "En general, {demora}, según la demanda. Algunos juegos pueden tardar {demora_larga}; en ese caso, la ficha lo avisa.")):
            texto = reemplazar(texto, t.datos)
            if texto:
                s.pie = re.sub(rf'<div hidden>(<dt>[^<]*</dt><dd id="pie-{clave}">)</dd>', lambda m: f"<div>{m[1]}{e(texto)}</dd>", s.pie)
        s.hojas = "\n  ".join([s.trozo(r'<div class="pedido-barra".*?</button>\s*</div>')] +
                              [s.trozo(rf'<dialog class="[^"]*" id="{i}".*?</dialog>') for i in ("pedido", "hoja-consola", "menu", "hoja")])
        s.transicion = s.trozo(r'<style>@media \(prefers-reduced-motion: no-preference\).*?</style>')
        s.instantanea = s.trozo(r'<script type="speculationrules">.*?</script>')

    def trozo(s, patron):
        m = re.search(patron, s.h, re.S)
        if not m:
            sys.exit(f"No encuentro en index.html: {patron}")
        return m[0]

    def pagina(s, ruta, titulo, descripcion, cuerpo, tipo, atributos="", imagen=None, datos=None, extra="", noindex=False):
        url = SITIO + ruta
        foto, ancho, alto = imagen or ("/img/vista-previa.png", 1200, 1200)
        return f'''<!doctype html>
<!-- Esta página la arma herramientas/armar.py: no editarla a mano. -->
<html lang="es-AR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(titulo)}</title>
  <meta name="description" content="{e(descripcion)}">
  {'<meta name="robots" content="noindex">' if noindex else f'<link rel="canonical" href="{url}">'}
  {'' if noindex else '<meta name="robots" content="max-image-preview:large">'}
  <meta property="og:type" content="website">
  <meta property="og:locale" content="es_AR">
  <meta property="og:site_name" content="MPL Juegos Digitales">
  <meta property="og:url" content="{url}">
  <meta property="og:title" content="{e(titulo)}">
  <meta property="og:description" content="{e(descripcion)}">
  <meta property="og:image" content="{SITIO}{foto}">
  <meta property="og:image:width" content="{ancho}">
  <meta property="og:image:height" content="{alto}">
  <meta name="twitter:card" content="{'summary' if ancho == alto else 'summary_large_image'}">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#4F1964">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/png" sizes="192x192" href="/img/favicon-192.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/img/apple-touch-icon.png">
  <link rel="preload" href="/fuentes/barlow-condensed-800.woff2" as="font" type="font/woff2" crossorigin>
  {extra}<link rel="stylesheet" href="/css/tienda.css">
  {s.transicion}
  {f'<script type="application/ld+json">{en_script(datos)}</script>' if datos else ''}
  {s.instantanea}
</head>
<body data-pagina="{tipo}"{atributos}>
  {s.encabezado}

  <div class="barra" id="barra">
    {s.fila}
  </div>

{cuerpo}

  {s.pie}

  {s.hojas}
{VISOR if tipo == "juego" else ""}
  <script src="/js/buscar.js"></script>
  <script src="/js/enlaces.js"></script>
  <script src="/js/preguntas.js"></script>
  <script src="/js/menu.js"></script>
  <script src="/js/pedido.js"></script>
  <script src="/js/contacto.js"></script>
  <script src="/js/tienda.js"></script>
  <script src="/js/movimiento.js"></script>
</body>
</html>
'''


ICONO_FLECHA = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9.3 5.3 7.9 6.7l5.3 5.3-5.3 5.3 1.4 1.4 6.7-6.7z"/></svg>'
ICONO_WA = re.search(r'<svg.*?</svg>', (RAIZ / "index.html").read_text(encoding="utf-8").split('data-consultar>')[1], re.S)[0]
ICONO_COMPARTIR = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M18 16a3 3 0 0 0-2.1.9l-7-4.1a3 3 0 0 0 0-1.6l7-4.1A3 3 0 1 0 15 5l.1.7-7 4.1a3 3 0 1 0 0 4.4l7 4.1L15 19a3 3 0 1 0 3-3Z"/></svg>'
VISOR = '''
  <!-- Visor: la foto tocada, a pantalla completa. Lo arma js/tienda.js. -->
  <dialog class="visor" id="visor" aria-label="Fotos del juego">
    <div class="visor-tira"></div>
    <div class="fotos-puntos" aria-hidden="true"></div>
    <button class="visor-cerrar" type="button" aria-label="Cerrar">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4Z"/></svg>
    </button>
  </dialog>
'''


def reemplazar(texto, datos):
    """"{demora}" y los demás por su valor; si falta alguno, None (esa línea no se muestra)."""
    claves = re.findall(r"\{(\w+)\}", texto)
    if any(not datos.get(k) for k in claves):
        return None
    return re.sub(r"\{(\w+)\}", lambda m: datos[m[1]], texto)


def respuesta(p, datos):
    """Lo mismo que parte() de js/preguntas.js: párrafos, listas y pasos."""
    out = []
    for r in p["respuesta"] if isinstance(p["respuesta"], list) else [p["respuesta"]]:
        if isinstance(r, str):
            t = reemplazar(r, datos)
            if t is None:
                return None
            out.append(f"<p>{e(t)}</p>")
        else:
            items, etiqueta = r.get("lista") or r.get("pasos") or [], "ol" if r.get("pasos") else "ul"
            items = [reemplazar(x, datos) for x in items]
            if None in items:
                return None
            out.append(f"<{etiqueta}>" + "".join(f"<li>{e(x)}</li>" for x in items) + f"</{etiqueta}>")
    return "".join(out)


# ---------- La página de un juego ----------
def cartel(j):
    """Lo mismo que cartelPrecio() de js/tienda.js, que lo vuelve a escribir con el precio del momento."""
    o = j["_o"]
    antes = f'<s class="anterior"><span class="oculto">Antes </span>{pesos(o["anterior"])}</s>' if o and o.get("anterior", 0) > o["contado"] else ""
    vence = f'<span class="vence">Válido hasta el {o["hasta"][8:10]}/{o["hasta"][5:7]}</span>' if o else ""
    return (f'<p class="precio{" en-oferta" if o else ""}"><span class="rotulo">Efectivo o transferencia</span>{antes}'
            f'<span class="contado">{pesos(j["_precio"])}</span>{vence}</p>')


def mini(f, consola=None):
    """Una tapa con nombre y precio (listas y "También te puede gustar")."""
    j = f["consolas"].get(consola) or f["juego"]
    destino = f"/juegos/{f['slug']}/" + (f"#{consola.lower()}" if consola and len(f["orden"]) > 1 else "")
    img = f'<img src="/{e(j["imagen"])}" alt="" width="480" height="605" loading="lazy" decoding="async">' if j.get("imagen") else ""
    precio = j["_precio"] if consola else f["precio"]
    clave = f["slug"] + (f"|{consola}" if consola else "")
    desde = "" if consola or len(f["consolas"]) < 2 or len({x["_precio"] for x in f["consolas"].values()}) < 2 else "Desde "
    return (f'<li class="mini"><a href="{destino}"><span class="mini-tapa">{img}</span><span class="mini-nombre">{e(f["nombre"])}</span>'
            f'<span class="mini-precio">{desde}<b data-precio="{clave}">{pesos(precio)}</b></span></a></li>')


def migas(pasos):
    lis = "".join(f'<li><a href="{r}">{e(n)}</a></li>' if r else f'<li aria-current="page">{e(n)}</li>' for n, r in pasos)
    return f'<nav class="migas" aria-label="Estás en"><ol>{lis}</ol></nav>'


def migas_datos(pasos, url):
    return {"@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": SITIO + (r or url)} for i, (n, r) in enumerate(pasos)]}


def oferta(j, url):
    d = {"@type": "Offer", "name": f"{j['nombre']} para {j['consola']}", "url": url + "#" + j["consola"].lower(), "priceCurrency": "ARS",
         "price": j["_precio"], "availability": "https://schema.org/" + ("PreOrder" if preventa(j) else "InStock"),
         "itemCondition": "https://schema.org/NewCondition", "seller": {"@id": SITIO + "/#tienda"}}
    hasta = j["_o"]["hasta"] if j["_o"] else (j.get("luego") or {}).get("desde")
    if hasta:
        d["priceValidUntil"] = hasta[:10]
    return d


def pagina_juego(t, m, f):
    ruta, nombre, orden = f"/juegos/{f['slug']}/", f["nombre"], f["orden"]
    consolas, url, j = y(sorted(orden)), SITIO + ruta, f["juego"]
    texto, sinopsis = f["texto"], f["texto"].get("sinopsis", "")
    foto = j.get("imagen_grande") or j.get("imagen") or ""
    titulo = next(x for x in (f"{nombre} digital para {consolas} | MPL Juegos Digitales", f"{nombre} digital {consolas} | MPL Juegos Digitales",
                              f"{nombre} digital {consolas} | MPL", f"{nombre} | MPL", nombre) if len(x) <= 66 or x == nombre)
    descripcion = recortar(f"{nombre} digital para {consolas} en cuenta primaria. {sinopsis or 'Pedilo por WhatsApp y pagá en efectivo o transferencia.'}", 158)

    etiquetas = "".join(f'<span class="etiqueta consola">{c}</span>' for c in orden)
    if f["disponible"]:
        compra = cartel(j) + f'<button class="boton-pedir" type="button" data-pedir-juego>{ICONO_WA}Pedir</button><div class="pj-cargando"></div>'
    else:
        compra = '<p class="ficha-nota">Hoy no está en el catálogo. Puede que lo tengamos igual: preguntanos por WhatsApp.</p>'
    selector = "".join(f'<button type="button" data-pj-consola="{c}" aria-pressed="{"true" if i == 0 else "false"}"><strong>{c}</strong>'
                       f'<span>{pesos(f["consolas"][c]["_precio"])}</span></button>' for i, c in enumerate(orden)) if len(f["consolas"]) > 1 else ""
    datos = [("Consola", j.get("consola", consolas) + (" (versión de PS4)" if RETRO in j.get("etiquetas", []) else "")),
             ("Audio", "" if j.get("audio_oferta") and not j.get("_o") else j.get("audio")), ("Peso", j.get("peso")), ("Género", ", ".join(f["generos"]))]
    dl = "".join(f"<dt>{k}</dt><dd>{e(v)}</dd>" for k, v in datos if v)

    fotos = ""
    if f["fotos"]:
        tira = "".join(f'<img class="foto" src="{e(u)}" alt="Captura de {e(nombre)}" width="640" height="360" decoding="async" loading="lazy">' for u in f["fotos"])
        fotos = f'''
    <section class="pj-fotos ficha-fotos" id="pj-fotos" aria-label="Fotos">
      <div class="fotos-tira" tabindex="0" aria-label="Fotos de {e(nombre)}. Tocá una para verla grande.">{tira}</div>
      <button class="fotos-flecha anterior" type="button" aria-label="Foto anterior">{ICONO_FLECHA}</button>
      <button class="fotos-flecha siguiente" type="button" aria-label="Foto siguiente">{ICONO_FLECHA}</button>
      <div class="fotos-puntos" aria-hidden="true"></div>
    </section>'''
    incluye = ""
    if texto.get("incluye"):
        incluye = '<div class="ficha-incluye"><h3>Este juego incluye:</h3><ul>' + "".join(f"<li>{e(x)}</li>" for x in texto["incluye"]) + "</ul></div>"
    if texto.get("nota"):
        incluye += f'<p class="ficha-nota">{e(texto["nota"])}</p>'
    trata = f'''
      <section class="pj-trata" data-entra>
        <h2 class="titulo">{"De qué trata" if sinopsis else "Qué trae"}</h2>
        {f'<p class="ficha-sinopsis">{e(sinopsis)}</p>' if sinopsis else ""}{incluye}
      </section>''' if sinopsis or incluye else ""
    dudas = "".join(f'<details class="pregunta"><summary>{e(q)}</summary><div class="respuesta">{r}</div></details>'
                    for q in DUDAS if q in t.preguntas for r in [respuesta(t.preguntas[q], t.datos)] if r)
    otros = "".join(mini(o) for o in t.parecidos(f))
    principal = orden[0]
    pasos = [("Inicio", "/"), (f"Juegos de {principal}", f"/{principal.lower()}/"), (nombre, None)]
    cuerpo = f'''  <main class="pj" id="contenido">
    <div class="pj-fondo" aria-hidden="true">{f'<img src="/{e(foto)}" alt="" width="480" height="605">' if foto else ""}</div>
    <div class="pj-arriba">
      <a class="volver" href="/" data-volver>{ICONO_FLECHA}Volver a los juegos</a>
      <button class="compartir" type="button" id="pj-compartir">{ICONO_COMPARTIR}<span id="pj-compartir-texto">Compartir</span></button>
    </div>
    <article class="pj-juego">
      <div class="pj-marco">{f'<img class="pj-tapa" id="pj-tapa" src="/{e(foto)}" alt="Tapa de {e(nombre)}" width="480" height="605" fetchpriority="high">' if foto else ""}</div>
      <div class="pj-cabeza">
        <div class="etiquetas" id="pj-etiquetas">{etiquetas}</div>
        <h1{' class="largo"' if len(nombre) > 36 else ''}>{e(nombre)}</h1>
        <p class="pj-bajada">Juego digital para {consolas}, en cuenta primaria.</p>
      </div>
      <div class="pj-comprar">
        <div class="pj-consolas" id="pj-consolas" role="group" aria-label="Elegí tu consola"{"" if selector else " hidden"}>{selector}</div>
        <div id="pj-compra">{compra}</div>
      </div>
    </article>{fotos}
    <div class="pj-detalle">{trata}
      <section class="pj-datos" data-entra>
        <h2 class="titulo">Datos</h2>
        <dl class="ficha-datos" id="pj-datos">{dl}</dl>
      </section>
      <section class="pj-dudas" data-entra>
        <h2 class="titulo">Antes de pedirlo</h2>
        <div class="preguntas-lista">{dudas}</div>
        <a class="ver-detalles" href="/#preguntas">Ver todas las preguntas{ICONO_FLECHA}</a>
      </section>
    </div>
    <section class="pj-mas" data-entra{"" if otros else " hidden"}>
      <h2 class="titulo">También te puede gustar</h2>
      <ul class="minis minis-tira">{otros}</ul>
    </section>
    {migas(pasos)}
  </main>'''
    producto = {"@type": ["Product", "VideoGame"], "@id": url + "#juego", "name": nombre, "url": url, "inLanguage": "es-AR",
                "gamePlatform": [f"PlayStation {c[2]}" for c in orden], "category": "Videojuegos"}
    if sinopsis:
        producto["description"] = sinopsis
    if foto:
        producto["image"] = [f"{SITIO}/{foto}"]
    if f["generos"]:
        producto["genre"] = f["generos"]
    ofertas = [oferta(x, url) for x in f["consolas"].values()]
    if len(ofertas) == 1:
        producto["offers"] = ofertas[0]
    elif ofertas:
        precios = [o["price"] for o in ofertas]
        producto["offers"] = {"@type": "AggregateOffer", "priceCurrency": "ARS", "lowPrice": min(precios), "highPrice": max(precios),
                              "offerCount": len(ofertas), "offers": ofertas}
    if not ofertas:
        producto["@type"] = "VideoGame"
        producto.pop("category")
    grafo = {"@context": "https://schema.org", "@graph": [producto, migas_datos(pasos, ruta),
             {"@type": "OnlineStore", "@id": SITIO + "/#tienda", "name": "MPL Juegos Digitales", "url": SITIO + "/"}]}
    precarga = f'<link rel="preload" href="/{e(foto)}" as="image" fetchpriority="high">\n  ' if foto else ""
    return ruta, m.pagina(ruta, titulo, descripcion, cuerpo, "juego", f' data-juego="{f["slug"]}" data-nombre="{e(nombre)}"',
                          vista_previa(j.get("imagen")), grafo, precarga)


# ---------- Listas ----------
def bajada_lista(t, que):
    d = t.datos
    return (f"{que} Son en cuenta primaria: los jugás desde tu propio usuario. Los pedís por WhatsApp y pagás en efectivo o por transferencia."
            + (f" La entrega tarda, en general, {d['demora']}." if d["demora"] else "")
            + (f" También atendemos en persona en {d['presencial']}." if d["presencial"] else ""))


def otras_listas(actual):
    links = [("/ps5/", "Juegos de PS5"), ("/ps4/", "Juegos de PS4"), ("/ps-plus/", "PS Plus"), ("/juegos/", "Todos los juegos")]
    return '<nav class="fichas-chicas" aria-label="Otras listas">' + "".join(f'<a href="{r}">{n}</a>' for r, n in links if r != actual) + "</nav>"


def pagina_lista(t, m, consola=None):
    ruta = f"/{consola.lower()}/" if consola else "/juegos/"
    fichas = t.disponibles(consola)
    n = len(fichas)
    que = f"Juegos digitales de {consola}" if consola else "Todos los juegos digitales de PS4 y PS5"
    titulo = f"Juegos digitales {consola} con precio en pesos | MPL Juegos Digitales" if consola else "Todos los juegos digitales de PS4 y PS5 | MPL Juegos Digitales"
    ejemplos = [f["nombre"] for f in sorted((x for x in fichas if x["popular"]), key=lambda x: x["popular"])[:3]]
    descripcion = recortar(f"{n} juegos digitales de {consola or 'PS4 y PS5'} con precio en pesos" + (f": {y(ejemplos)} y más" if ejemplos else "")
                           + ". Pedí por WhatsApp y pagá en efectivo o transferencia.", 158)
    populares = sorted((f for f in fichas if (f["consolas"].get(consola, {}) if consola else f).get("popular")),
                       key=lambda f: f["consolas"][consola]["popular"] if consola else f["popular"])[:12]
    q = f"ver={consola.lower()}" if consola else "ver=todos"
    generos = "".join(f'<a href="/?{q}&amp;genero={e(g).replace(" ", "%20")}">{e(g)}</a>' for g in t.generos if any(g in f["generos"] for f in fichas))
    pasos = [("Inicio", "/"), (f"Juegos de {consola}" if consola else "Todos los juegos", None)]
    cuerpo = f'''  <main class="listado" id="contenido">
    <div class="pj-arriba"><a class="volver" href="/" data-volver>{ICONO_FLECHA}Volver a los juegos</a></div>
    <h1 class="titulo">{que}</h1>
    <p class="aclaracion">{e(bajada_lista(t, f"{n} juegos con su precio en pesos."))}</p>
    {otras_listas(ruta)}
    <section data-entra{"" if populares else " hidden"}>
      <h2 class="titulo">Populares</h2>
      <ul class="minis">{"".join(mini(f, consola) for f in populares)}</ul>
    </section>
    <section>
      <h2 class="titulo">Por género</h2>
      <nav class="fichas-chicas" aria-label="Géneros">{generos}</nav>
    </section>
    <section>
      <h2 class="titulo">De la A a la Z</h2>
      <ul class="minis">{"".join(mini(f, consola) for f in fichas)}</ul>
    </section>
    {migas(pasos)}
  </main>'''
    grafo = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "name": que, "url": SITIO + ruta, "inLanguage": "es-AR", "isPartOf": {"@id": SITIO + "/#web"}}, migas_datos(pasos, ruta)]}
    return ruta, m.pagina(ruta, titulo, descripcion, cuerpo, "lista", datos=grafo)


def pagina_psplus(t, m):
    ruta, textos, precios = "/ps-plus/", leer("psplus.json"), t.cat.get("ps_plus") or {}
    for c in precios.values():
        for plan in c.values():
            for x in plan.values():
                ponerse_al_dia(x)
    meses, nombre_mes = ["1", "3", "12"], {"1": "1 mes", "3": "3 meses", "12": "12 meses"}
    consolas = [c for c in ("PS5", "PS4") if all((precios.get(c, {}).get(p["id"], {}).get(k) or {}).get("contado") for p in textos["planes"] for k in meses)]
    if not consolas:
        return None
    tablas = "".join(f'<table class="tabla-precios"><caption>PS Plus para {c}</caption><thead><tr><th scope="col">Plan</th>'
                     + "".join(f'<th scope="col">{nombre_mes[k]}</th>' for k in meses) + "</tr></thead><tbody>"
                     + "".join(f'<tr><th scope="row">{e(p["nombre"])}</th>' + "".join(f'<td>{pesos(precios[c][p["id"]][k]["contado"])}</td>' for k in meses) + "</tr>"
                               for p in textos["planes"]) + "</tbody></table>" for c in consolas)
    pasos = [("Inicio", "/"), ("PS Plus", None)]
    dudas = [q for q in t.preguntas if "PS Plus" in q]
    dudas = "".join(f'<details class="pregunta"><summary>{e(q)}</summary><div class="respuesta">{r}</div></details>'
                    for q in dudas for r in [respuesta(t.preguntas[q], t.datos)] if r)
    cuerpo = f'''  <main class="listado en-psplus" id="contenido">
    <div class="pj-arriba"><a class="volver" href="/" data-volver>{ICONO_FLECHA}Volver a los juegos</a></div>
    <h1 class="titulo">PS Plus para PS4 y PS5</h1>
    <section class="psplus" id="ps-plus" aria-label="Planes"></section>
    <section data-entra>
      <h2 class="titulo">Todos los precios</h2>
      <p class="aclaracion">En pesos, en efectivo o por transferencia.</p>
      <div class="tablas">{tablas}</div>
    </section>
    <section class="pj-dudas"{"" if dudas else " hidden"}><div class="preguntas-lista">{dudas}</div></section>
    {otras_listas(ruta)}
    {migas(pasos)}
  </main>'''
    grafo = {"@context": "https://schema.org", "@graph": [migas_datos(pasos, ruta)]}
    return ruta, m.pagina(ruta, "PS Plus Essential, Extra y Deluxe para PS4 y PS5: precios | MPL",
                          "PS Plus Essential, Extra y Deluxe por 1, 3 o 12 meses, con precio en pesos para PS4 y PS5. Pedilo por WhatsApp y pagá en efectivo o transferencia.",
                          cuerpo, "psplus", datos=grafo)


def pagina_404(m):
    cuerpo = f'''  <main class="listado" id="contenido">
    <div class="sin-resultados">
      <h1 class="titulo">No encontramos esa página</h1>
      <p>Buscá tu juego acá arriba o mirá la lista completa.</p>
      <a class="boton-pedir" href="/juegos/">Ver todos los juegos</a>
    </div>
  </main>
  <script>
    // Un juego recién agregado que todavía no tiene su página: se busca en la portada.
    var m = /^\\/juegos\\/([a-z0-9-]+)\\/?$/.exec(location.pathname);
    if (m) location.replace('/?buscar=' + encodeURIComponent(m[1].replace(/-/g, ' ')));
  </script>'''
    return m.pagina("/404.html", "No encontramos esa página | MPL Juegos Digitales", "Buscá tu juego en MPL Juegos Digitales.", cuerpo, "lista", noindex=True)


# ---------- La imagen que sale al compartir el link ----------
def vista_previa(imagen):
    """800×420: la tapa entera sobre su propio color desenfocado, con el logo tal cual. Se arma una sola vez por tapa."""
    if not imagen or not (RAIZ / imagen).exists():
        return None
    destino = "img/v/" + pathlib.Path(imagen).stem + ".jpg"
    if not (RAIZ / destino).exists():
        try:
            from PIL import Image, ImageEnhance, ImageFilter
        except ImportError:
            return None
        W, H = 800, 420
        tapa = Image.open(RAIZ / imagen).convert("RGB")
        fondo = ImageEnhance.Brightness(tapa.resize((80, 101)).filter(ImageFilter.GaussianBlur(7)).resize((W, round(W * 101 / 80)), Image.BICUBIC)).enhance(.5)
        lienzo = fondo.crop((0, (fondo.height - H) // 2, W, (fondo.height - H) // 2 + H))
        alto = H - 40
        t = tapa.resize((round(alto * tapa.width / tapa.height), alto), Image.LANCZOS)
        lienzo.paste(t, (48, 20))
        logo = Image.open(RAIZ / "LOGO_MPL_sin_fondo.png").convert("RGBA")
        ancho = W - (48 + t.width) - 80
        logo = logo.resize((ancho, round(ancho * logo.height / logo.width)), Image.LANCZOS)
        lienzo.paste(logo, (48 + t.width + 40, (H - logo.height) // 2), logo)
        (RAIZ / destino).parent.mkdir(exist_ok=True)
        lienzo.save(RAIZ / destino, "JPEG", quality=80, progressive=True)
    return "/" + destino, 800, 420


# ---------- Escribir ----------
cambiados = set()


def escribir(ruta, texto):
    """Escribe solo si cambió: así el historial y las fechas del mapa del sitio dicen la verdad."""
    p = RAIZ / ruta
    if p.exists() and p.read_text(encoding="utf-8") == texto:
        return
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(texto, encoding="utf-8", newline="\n")
    cambiados.add(ruta)


def mapa(paginas):
    archivo = RAIZ / "sitemap.xml"
    antes = dict(re.findall(r"<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>", archivo.read_text(encoding="utf-8"))) if archivo.exists() else {}
    hoy = AHORA.date().isoformat()
    filas = []
    for ruta, cambio in paginas:
        url = SITIO + ruta
        filas.append(f"  <url><loc>{url}</loc><lastmod>{hoy if cambio or url not in antes else antes[url]}</lastmod></url>")
    escribir("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(filas) + "\n</urlset>\n")


def main():
    t = Tienda()
    m = Molde(t)
    paginas = []
    for armada in [pagina_lista(t, m, "PS5"), pagina_lista(t, m, "PS4"), pagina_psplus(t, m), pagina_lista(t, m)]:
        if armada:
            escribir(armada[0].strip("/") + "/index.html", armada[1])
            paginas.append(armada[0])
    for f in sorted(t.fichas.values(), key=lambda f: f["slug"]):
        ruta, texto = pagina_juego(t, m, f)
        escribir(ruta.strip("/") + "/index.html", texto)
        if f["disponible"]:
            paginas.append(ruta)
    escribir("404.html", pagina_404(m))
    # La portada cambia de contenido con cada catálogo.
    mapa([("/", bool(cambiados))] + [(r, r.strip("/") + "/index.html" in cambiados) for r in paginas])
    print(f"{len(paginas)} páginas; {len(cambiados)} archivos cambiados")


if __name__ == "__main__":
    main()
