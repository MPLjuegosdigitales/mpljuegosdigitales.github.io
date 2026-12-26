# mpljuegosdigitales.github.io

Tienda de MPL Juegos Digitales: https://mpljuegosdigitales.com (GitHub Pages, rama main; la dirección vieja
https://mpljuegosdigitales.github.io redirige sola al dominio).
El catálogo (`catalog.json` e `img/j/`) lo publica todos los días a las 9:00 el repo privado
[mpl-precios](https://github.com/MPLjuegosdigitales/mpl-precios).

## Cómo trabajamos (Mateo y Luca)

```
git clone https://github.com/MPLjuegosdigitales/mpljuegosdigitales.github.io.git
git clone https://github.com/MPLjuegosdigitales/mpl-precios.git
```

1. Antes de empezar: `git checkout main` y `git pull`. El bot sube `catalog.json` a main todos los días.
2. Cada cambio en su propia rama: `git checkout -b nombre-del-cambio`.
3. Subí la rama y abrí un PR a main (`gh pr create`). El otro lo revisa antes de unirlo.
4. Nadie sube directo a main (solo el bot). `catalog.json` e `img/j/` no se editan a mano.

5. Las páginas de los juegos (`juegos/`, `ps4/`, `ps5/`, `ps-plus/`, `sitemap.xml`) se arman solas con el catálogo
   (`herramientas/armar.py`, lo corre GitHub): no se editan a mano. Para armarlas al instante: Actions → "Armar las
   páginas de los juegos" → Run workflow.

Las reglas completas están en `CLAUDE.md` (las lee también Claude Code).

## Reseñas de Google: cómo agregar una (1 minuto)

Las reseñas del final de la portada ("Lo que dicen nuestros clientes", arriba del pie) salen de `resenas.json`, que
cargamos a mano Mateo o Luca copiando cada reseña de Google. El bot no lo toca. Se muestran **todas** las del archivo
(sin filtrar por estrellas), de la más nueva a la más vieja, y con ellas se calculan el promedio y la cantidad. Si el
archivo está vacío (`[]`), no se ve nada de reseñas. La web no pide reseñas: el link para dejar una lo mandamos por
WhatsApp.

1. En GitHub, abrí `resenas.json` (rama main) y tocá el lápiz (Edit), o hacelo en una rama si preferís un PR.
2. Agregá la reseña entre los corchetes, copiando de Google:
   - `nombre`: como figura en Google.
   - `estrellas`: un número del 1 al 5, sin comillas.
   - `texto`: el texto tal cual. Si la reseña es solo de estrellas, `""`. Si tiene comillas dobles, van como `\"`.
   - `fecha`: dd/mm/aaaa (Google dice "hace 2 días": poné la fecha de ese día).
   - `link`: el link de la reseña en Google Maps. En Maps, abrí la reseña → los tres puntitos o "Compartir" →
     "Copiar vínculo". Tiene que empezar con `https://maps.app.goo.gl/`, `https://goo.gl/maps/`,
     `https://www.google.com/maps/` (o `.com.ar`) o `https://maps.google.com/`. **Sin link, o con un link de otro lado,
     la reseña no se muestra** (es lo que prueba que la reseña está en Google).
3. Guardá (Commit changes). En unos minutos se ve en la web.

Ejemplo con una sola reseña (los datos son de muestra, no los copies):

```json
[
  {"nombre": "Nombre como figura en Google", "estrellas": 5, "texto": "Lo que escribió el cliente.", "fecha": "28/11/2026", "link": "https://maps.app.goo.gl/XXXXXXXX"}
]
```

Para la segunda y las siguientes, separalas con una coma (el orden en el archivo no importa: la web ordena por
fecha):

```json
[
  {"nombre": "Nombre como figura en Google", "estrellas": 5, "texto": "Lo que escribió el cliente.", "fecha": "28/11/2026", "link": "https://maps.app.goo.gl/XXXXXXXX"},
  {"nombre": "Otro nombre", "estrellas": 4, "texto": "", "fecha": "30/11/2026", "link": "https://maps.app.goo.gl/YYYYYYYY"}
]
```

Si una reseña no aparece, le falta el nombre, las estrellas no son de 1 a 5, la fecha no es dd/mm/aaaa o el link no es
de Google Maps (la consola del navegador dice cuál). Si no aparece ninguna, al archivo le falta o le sobra una coma o
una comilla: pegalo en https://jsonlint.com para ver dónde.

El link de "Ver todas en Google" está en `config.json` de mpl-precios (`resenas_google.ver_todas`) y llega en
`catalog.json`.
