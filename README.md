# Caporales Mi Viejo

Sitio web de la agrupación Caporales Mi Viejo, hecho con Angular 22 (componentes standalone, Signals, sin Zone.js).

## Requisitos

- Node.js 22.22.3 o superior
- npm

## Comandos

```bash
npm install
npm run dev     # servidor de desarrollo en http://localhost:4200
npm test        # pruebas unitarias (Vitest)
npm run build   # compilación de producción en dist/browser
```

## Editar el contenido (sin tocar código)

Todo el contenido está en **`public/content/contenido.json`**: cifras, eventos, noticias, historia, galería, videos, filiales, guías, filas e indumentaria. Basta con editar ese archivo y volver a publicar; el sitio lo carga al iniciar.

- **Eventos**: `date` en formato `AAAA-MM-DD` (vacío = "Fecha por confirmar"); `time` y `category` son opcionales. El evento más próximo aparece como destacado.
- **Noticias**: `category` y `caption` (pie de foto). Para varios párrafos en `body`, sepáralos con una línea en blanco (`\n\n`).
- **Imágenes**: el campo `image` es opcional en todo el contenido; sin él, cada sección se muestra en su versión tipográfica. Usa solo fotos propias de la agrupación, en `public/assets/images/`, referenciadas por nombre de archivo. La galería y los videos muestran un aviso mientras estén vacíos.

La clave del formulario (Web3Forms) está en `src/app/core/config.ts`.

## Organización del código

```
src/app/
  core/        Lógica sin interfaz: modelos, ContentService, fechas, textos, autoplay (+ pruebas *.spec.ts)
  shared/      Piezas reutilizables: íconos, encabezados, portada interna, directivas reveal/countUp/swipe
  features/    Componentes de cada funcionalidad con su propio CSS
    events/      Cartelera estilo boletería (destacado + tarjetas)
    news/        Carrusel de noticias
    timeline/    Línea de tiempo vertical
  pages/       Una página por ruta, cargada solo al visitarla, con su propio CSS
  app.*        Estructura común (cabecera, menú, pie), rutas y configuración
src/styles.css  Variables de diseño y estilos globales compartidos
```

## Video de portada

La portada usa `public/assets/video/portada-720.mp4` (escritorio), `portada-480.mp4` (celular) y `portada-poster.jpg`. El original en alta calidad está en `media-original/`, fuera de `public/`, para que no se publique.

## Publicación

Netlify y Vercel compilan con `npm run build` y publican `dist/browser`. Ambas redirigen todas las rutas a `index.html` para que funcionen al abrirse directamente.
