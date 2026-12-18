# Giovanelli Studio — sitio web

Sitio estático hecho con [Astro](https://astro.build), GSAP y Lenis. Se publica en Vercel: https://giovanelli.vercel.app

## Requisitos

- Node.js 22.23 o superior (`node -v` para ver tu versión).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm install` | Descarga las dependencias (solo la primera vez o si cambia `package.json`). |
| `npm run dev` | Levanta el sitio en modo desarrollo en http://localhost:4321 y se recarga solo al guardar. |
| `npm run build` | Genera la versión final en la carpeta `dist/` (es lo que corre Vercel). |
| `npm run preview` | Sirve la carpeta `dist/` para revisarla antes de publicar. |
| `npm run check` | Revisa errores de TypeScript y de los componentes. |
| `npm test` | Corre los tests del cálculo del presupuesto y del mensaje del formulario. |

## Dónde se editan los contenidos

Todo el texto vive en `src/data/`, separado del diseño. Después de editar, guardá y mirá el cambio con `npm run dev`.

| Archivo | Qué tiene |
|---|---|
| `site.ts` | Metadatos (título, descripción), contacto (WhatsApp, Instagram, email), navegación y textos del hero, "Sobre mí", contacto y footer. |
| `hero.ts` | Los videos de fondo del hero. |
| `works.ts` | La lista de trabajos. Para quitar uno, borrá su bloque; la lista se ajusta sola. |
| `testimonials.ts` | Las citas de clientes. |
| `workana.ts` | Las métricas de Workana de "Sobre mí". |
| `process.ts` | Los 6 pasos de "Cómo trabajamos". |
| `budget.ts` | Precios del simulador, fecha de fin de la oferta y sus textos. |

### Imágenes y videos de los trabajos

- Capturas de escritorio: `public/works/{slug}-{n}.webp` (1600 px) y `{slug}-{n}-sm.webp` (800 px).
- Capturas de celular: `public/works/{slug}-m{n}.webp` (540 px).
- Video del recorrido: `public/videos/{slug}-full.mp4`.
- `public/works/manifest.json` lista qué capturas hay de cada trabajo con su ancho y alto.

### Precios y oferta

En `src/data/budget.ts`: cada opción tiene su precio, y la oferta tiene su fecha de fin. Cuando la fecha pasa, el sitio deja de mostrar la oferta solo. Si cambiás precios, corré `npm test` y actualizá los totales esperados en `tests/budget.test.ts`.

## Variables de entorno

Copiá `.env.example` como `.env` y completá los valores. **El `.env` no se sube a Git** (está en `.gitignore`).

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `PUBLIC_SITE_URL` | URL final del sitio: canonical, sitemap, Open Graph y datos estructurados. Hoy `https://giovanelli.vercel.app`. | Sí |
| `PUBLIC_WEB3FORMS_KEY` | Clave de Web3Forms: los mensajes del formulario llegan por email. Sin clave, el formulario abre WhatsApp con el mensaje armado. | Sí, en producción |
| `PUBLIC_GA_ID` | ID de Google Analytics 4 (`G-XXXXXXXXXX`). Si existe, aparece un aviso de cookies y GA4 solo se carga si la persona acepta. | No |

La clave de Web3Forms no es un secreto crítico (el navegador la ve por diseño y solo sirve para enviarte mensajes), pero igual no va en Git.

En Vercel, las mismas variables van en **Settings → Environment Variables**. Si cambiás alguna, hacé **Redeploy** para que tome efecto.

## Analítica

- **Vercel Web Analytics** viene activado y no usa cookies. Para ver los datos: proyecto en Vercel → **Analytics** → *Enable* (la primera vez).
- **Google Analytics 4** es opcional: solo con `PUBLIC_GA_ID` y después del consentimiento.

## Publicar con Git y Vercel

1. Crear un repositorio **vacío** en GitHub llamado `giovanelli-web` (sin README).
2. En la carpeta del proyecto:

```powershell
git init
git add .
git commit -m "Primer commit: sitio de Giovanelli Studio"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/giovanelli-web.git
git push -u origin main
```

3. En vercel.com → **Add New… → Project** → importar el repositorio. El preset **Astro** se detecta solo (Build: `npm run build`, Output: `dist`). El proyecto debe llamarse **`giovanelli`** para que la URL sea `https://giovanelli.vercel.app`. Cargar las variables de entorno y **Deploy**.
4. Desde ahí, **cada `git push` a `main` publica solo**; las otras ramas generan versiones de prueba (*previews*).

Antes del primer push, verificá que `.gitignore` incluya `node_modules`, `dist`, `.env`, `.vercel` y `.astro`, y que no haya claves en el código.

## Cambiar a un dominio propio

1. Vercel → proyecto → **Settings → Domains** → agregar el dominio y seguir los pasos de DNS que indica.
2. Cambiar `PUBLIC_SITE_URL` al dominio nuevo (en `.env` y en Vercel).
3. Actualizar la línea `Sitemap:` de `public/robots.txt`.
4. **Redeploy**.
