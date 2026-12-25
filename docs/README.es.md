# website-to-video

[English](../README.md) · [简体中文](README.zh-CN.md) · **Español** · [Português](README.pt-BR.md) · [Русский](README.ru.md)

Graba cualquier sitio web como un vídeo con desplazamiento fluido, un GIF o un WebP animado para tu README, tu portafolio o tus redes sociales. Un solo comando, sin crear una cuenta.

```sh
npx website-to-video example.com
```

[![Grabación del sitio Nullarc](nullarc.webp)](https://it-company-template-pink.vercel.app/)

[![Grabación del sitio Corvane Geospatial](corvane.webp)](https://corvane-geospatial-demo.vercel.app/)

Los dos vídeos se hicieron con esta herramienta: [Nullarc](https://github.com/rever273/it-company-template) y [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial).

Sirve para archivos README, portafolios, publicaciones en redes sociales, presentaciones para clientes, documentación y para guardar el aspecto de un sitio antes de rediseñarlo. Funciona con cualquier página pública, no solo con las tuyas.

## Por qué es fluido

Una grabadora de pantalla trabaja en tiempo real, así que un equipo sobrecargado pierde fotogramas. Esta herramienta detiene el reloj dentro de la página, lo adelanta exactamente un fotograma, captura una imagen y repite. Las animaciones CSS, WebGL, los vídeos y los contadores se mueven de forma uniforme incluso en un portátil lento.

## Inicio rápido para principiantes

1. Instala [Node.js](https://nodejs.org) 22.12 o posterior. Pulsa **Get Node.js**, descarga el instalador y ejecútalo.
2. Abre una terminal. En Windows pulsa **Win**, escribe `cmd` y pulsa Enter. En Mac pulsa **Cmd + Espacio**, escribe `Terminal` y pulsa Enter.
3. Escribe esta línea y pulsa Enter:

   ```sh
   npx website-to-video
   ```

4. La primera vez, npm pregunta si quieres instalar el paquete. Pulsa **y** y luego Enter. Después escribe la dirección de una página, por ejemplo `en.wikipedia.org/wiki/Koala`, y responde a unas preguntas breves en inglés. Enter elige la respuesta habitual.
5. Espera unos minutos. Las páginas largas tardan más. La terminal mostrará la lista de archivos. Están en la carpeta donde se abrió la terminal, normalmente tu carpeta de usuario.

Necesitas Chrome o Edge. Si no tienes ninguno, la herramienta descarga una sola vez su propia copia de Chrome.

## Qué obtienes

Una carpeta con el nombre de la página, dentro de `website-to-video`:

| Archivo | Qué es |
| --- | --- |
| `video.webp` | El vídeo. GitHub lo reproduce directamente en el README |
| `screenshot.png` | El primer fotograma como imagen |
| `README-snippet.md` | Markdown listo para usar, con el vídeo, el título y el enlace (para WebP y GIF) |
| `site.json` | Título, descripción, idioma, icono e imagen social de la página |

**Para poner el vídeo en tu README,** copia la carpeta en tu proyecto, pega el texto de `README-snippet.md` y comprueba que la ruta del vídeo sea correcta.

## Recetas

```sh
# Dentro de una ventana de navegador, con tema oscuro
npx website-to-video example.com --frame browser --theme dark

# En un teléfono
npx website-to-video example.com --frame phone

# Tu propio sitio mientras trabajas en él
npx website-to-video localhost:3000

# También GIF y MP4, cada archivo de 5 MB como máximo
npx website-to-video example.com --format webp,gif,mp4 --max-size 5mb

# Parar en la sección de precios y volver arriba, para que la repetición no dé un salto
npx website-to-video example.com --to "#pricing" --loop

# Quitar un botón de chat
npx website-to-video example.com --hide ".chat-button"
```

**¿Qué formato elegir?** WebP para un README: ligero y nítido. GIF donde no se acepta WebP: pesa más y tiene menos colores. MP4 para redes sociales y presentaciones: un README no reproduce un archivo MP4 del repositorio.

## Opciones

| Opción | Significado | Por defecto |
| --- | --- | --- |
| `--format` | `webp`, `gif`, `mp4` o varios separados por comas | `webp` |
| `--device` | `desktop`, `tablet` o `phone` | `desktop` |
| `--viewport` | Tamaño de la página en el navegador, como `1280x720` | según el dispositivo |
| `--frame` | Marco alrededor de la página: `browser` o `phone` | ninguno |
| `--background` | Color detrás del marco, como `"#ffffff"` | transparente en WebP, blanco en GIF y MP4 |
| `--theme` | `dark` o `light`, para sitios que siguen el ajuste del sistema | lo decide el sitio |
| `--to` | Dónde parar: `60%`, `2400` píxeles o un selector CSS | el final de la página |
| `--short` | Solo las primeras 10 pantallas, para un archivo más ligero | desactivado |
| `--duration` | Duración en segundos, de 1 a 120 | según la altura de la página |
| `--wait` | Segundos de espera para que termine una animación de entrada | 1 |
| `--loop` | Volver arriba al final | desactivado |
| `--width` | Ancho del vídeo en píxeles | 960, tableta 640, teléfono 390 |
| `--fps` | Fotogramas por segundo, de 5 a 60 | 30 |
| `--quality` | De 10 a 100 | 75 |
| `--max-size` | Baja la calidad, los fotogramas por segundo y el tamaño para cumplir el límite. `0` quita el límite | `10mb` |
| `--hide` | Selector CSS de algo que ocultar. Se puede usar varias veces | ninguno |
| `--keep-banners` | Dejar en la imagen los avisos de cookies y los botones de chat | desactivado |
| `--no-screenshot` | No guardar `screenshot.png` | desactivado |
| `--credit` | Añadir al fragmento una pequeña línea «Recorded with» | desactivado |
| `--out` | Carpeta para los resultados | `website-to-video` |
| `--manual` | Abre una ventana donde primero inicias sesión o cierras ventanas emergentes | desactivado |
| `--live` | Graba en tiempo real, para páginas que quedan en blanco o congeladas | desactivado |
| `--yes`, `-y` | Sin preguntas: usa las respuestas habituales y solo pide la dirección si falta | desactivado |
| `--browser` | Ruta de Chrome o Edge | se detecta automáticamente |

## Si algo sale mal

| Qué ves | Qué hacer |
| --- | --- |
| Windows dice que la ejecución de scripts está deshabilitada | Usa `cmd` en lugar de PowerShell |
| Errores por una dirección con `&` o un color con `#` | Ponlo entre comillas: `"example.com/?a=1&b=2"` |
| El sitio respondió con el error 403 o pide demostrar que eres una persona | Usa `--manual`: supera tú la comprobación en la ventana y pulsa Enter en la terminal. Algunos sitios se niegan igualmente; en ese caso solo sirve un grabador de pantalla normal |
| La página pide contraseña | `--manual`: inicia sesión tú y pulsa Enter en la terminal |
| Hay partes en blanco o congeladas | Prueba `--live` |
| Una ventana emergente tapa la página | `--hide` con su selector CSS, o `--manual` |
| No aparece el tema oscuro | El sitio tiene su propio botón. Púlsalo con `--manual` |
| El vídeo se ve borroso | Sube `--max-size` o acórtalo con `--short` o `--duration` |

Los avisos de cookies solo se ocultan. La herramienta no pulsa nada, así que nunca acepta nada en tu nombre.

Las imágenes GIF y WebP animadas que ya forman parte de la página mantienen su propio ritmo. Algunos sitios prohíben grabar su contenido, así que compruébalo antes de publicar una página que no es tuya.

## Uso desde código

```sh
npm install website-to-video
```

Guarda esto como `record.mjs` y ejecuta `node record.mjs`:

```js
import { record } from 'website-to-video';

const { videos, site } = await record('https://example.com', { frame: 'browser', maxSize: '5mb' });
console.log(site.title, videos[0].file);
```

Las opciones se llaman igual que en la tabla, escritas como `maxSize` y `keepBanners`. La excepción es `--no-screenshot`: escribe `screenshot: false`. Los tipos están incluidos.

## Más proyectos del autor

- [Nullarc](https://github.com/rever273/it-company-template): plantilla animada en Astro para una empresa de software. [Ver](https://it-company-template-pink.vercel.app/)
- [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial): sitio de una empresa de topografía con Next.js y Three.js. [Ver](https://corvane-geospatial-demo.vercel.app/)
- Todo lo demás está en [github.com/rever273](https://github.com/rever273)

Si te ahorró tiempo, una estrella ayuda a que otras personas lo encuentren.

## Licencia

[MIT](../LICENSE). Funciona en Windows, macOS y Linux. Tus páginas nunca salen de tu equipo.
