## Why

La galería de la home ("Únicos como tu mascota") está hardcodeada en `components/web/GallerySection.tsx`: seis imágenes fijas en `public/images/`, con textos alternativos escritos en código. Cada cambio de fotos exige un deploy. Melizza quiere renovar la galería con fotos nuevas de clientes y productos de forma autónoma desde el CMS, como ya hace con el catálogo y el canal mayorista.

## What Changes

- Nueva sección **Galería** en el CMS (`/admin/galeria`) donde Melizza puede:
  - **Reemplazar** cualquier imagen actual por otra subida desde su PC.
  - **Agregar** y **quitar** imágenes, respetando que la galería publicada tenga siempre filas completas de 3 imágenes (cantidad de imágenes activas múltiplo de 3, entre 3 y 12).
  - **Pausar** una imagen (`isActive`) en lugar de eliminarla: deja de mostrarse en la web, conserva su archivo y su lugar en el orden, y se puede reactivar.
  - Cargar un **texto alternativo ("alt")** opcional por imagen.
  - **Ordenar** las imágenes con **arrastrar y soltar** (drag & drop).
  - Guardar todos los cambios juntos con **"Guardar cambios"**: la web nunca muestra un estado intermedio con filas incompletas.
  - Leer, al subir una foto, un **texto de recomendaciones** (preferir WebP, imagen liviana, resolución máxima sugerida).
- Las imágenes se suben a **Vercel Blob** directamente desde el navegador (sin pasar por el límite de 4,5 MB de las funciones de Vercel), sin compresión ni redimensionamiento previo. El Blob store es **privado**: las imágenes se leen mediante una ruta proxy pública propia (`/api/gallery/media/...`) que el servidor sirve con caché larga. La base de datos guarda URL, `pathname`, orden, alt y estado. El Blob store es **único y compartido** entre producción y desarrollo, por lo que los archivos se separan con prefijos de ruta por entorno.
- La home lee la galería activa desde la base de datos y la sirve con `next/image`. En mobile (2 columnas), si la cantidad es impar, la última imagen ocupa toda la fila. Si la base de datos no responde o no hay imágenes activas, usa las seis imágenes actuales como respaldo estático.
- Al quitar o reemplazar una imagen, el archivo anterior se elimina de Vercel Blob (pausar no elimina nada).
- Seed inicial: sube las seis imágenes actuales de `public/images/` a Vercel Blob conservando sus textos alternativos actuales, de modo que el primer deploy no cambie nada visible.

## Capabilities

### New Capabilities

- `gallery-management`: administración de la galería en el CMS (listado, reemplazo, alta, baja, pausa, alt, orden por drag & drop, recomendaciones de carga, guardado atómico con validación de filas completas) y su API.
- `gallery-media-storage`: subida a Vercel Blob (autorización solo para administradores, tipos y tamaños permitidos, validación de URLs propias, limpieza de archivos, prefijos por entorno en un store compartido).

### Modified Capabilities

- `landing-ux`: el requirement "Galería con grilla uniforme" pasa a alimentarse de la base de datos (imágenes activas, orden y alt del CMS), con respaldo estático y con la última imagen a ancho completo en mobile cuando la cantidad es impar.

## Impact

- **Prisma:** modelo nuevo `GalleryImage` (`gallery_images`) + migración aditiva; seed `prisma/seed-gallery.ts`.
- **Dependencias:** se agrega `@vercel/blob`. Se reutiliza `@dnd-kit/core` / `@dnd-kit/sortable`, ya instalados y sin uso.
- **Variables de entorno:** `BLOB_READ_WRITE_TOKEN` y `BLOB_STORE_ID` (ya en `.env`) se incorporan a `lib/env.ts` y `.env.example`; `GALLERY_STORAGE_ENV` opcional para scripts locales contra producción.
- **API:** `app/api/gallery/` (lectura y guardado, admin), `app/api/gallery/upload/` (token de subida y descarte de subidas no guardadas, admin) y `app/api/gallery/media/[...pathname]` (lectura pública de archivos del Blob privado).
- **CMS:** página `app/admin/(protected)/galeria/`, componentes y hooks `use-gallery-*.ts`, grupo "Sitio web" en `components/admin/admin-sidebar.tsx`.
- **Público:** `app/page.tsx` y `components/web/GallerySection.tsx` (imágenes servidas por la ruta proxy; sin cambios en `next.config.ts`).
- **BD compartida con `tikkiguau-tiendas`:** solo se agrega una tabla nueva, sin FK a tablas existentes. `tikkiguau-tiendas` queda **fuera de alcance**.

## Non-goals

- Recorte, edición, filtros o punto focal de imágenes en el CMS; compresión o redimensionamiento previo a la subida.
- Más de 12 imágenes activas: si Melizza lo necesita más adelante se evaluará un carrusel dinámico (otro change).
- Lightbox o ampliación al hacer clic (se mantiene solo el zoom suave al pasar el mouse).
- Galerías múltiples, álbumes, categorías, títulos visibles o programación de publicaciones.
- Gestionar desde el CMS otras imágenes del sitio (Hero, testimonios, logo, OG) o una biblioteca de medios.
- Control de edición concurrente (usuario único: "última escritura gana").
- Script de limpieza de archivos huérfanos en Vercel Blob (follow-up).
- Modificar `tikkiguau-tiendas`.

## Impacto en datos existentes

- **Órdenes, catálogo y mayorista:** sin cambios; cero escrituras sobre tablas existentes.
- **Migración:** aditiva (`CREATE TABLE gallery_images` + índice). Se prueba en el branch Development de Neon y luego se aplica en producción **antes** del deploy del código.
- **Imágenes actuales:** los archivos de `public/images/` se conservan como respaldo estático; el seed crea copias en Vercel Blob por entorno (cada entorno tiene sus propios registros y su propio prefijo de archivos).
- **Seed:** idempotente; solo inserta si la tabla está vacía, para no pisar la galería editada por Melizza.
- **Almacenamiento:** Vercel Blob pasa a ser un servicio con cuota a monitorear (ver riesgos en `design.md`).
