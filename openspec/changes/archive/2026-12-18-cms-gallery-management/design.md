## Context

La sección Galería de la home (`components/web/GallerySection.tsx`) renderiza un arreglo estático `ITEMS` de seis imágenes en `public/images/` con `next/image`, en una grilla `grid-cols-2 lg:grid-cols-3` de celdas `aspect-[4/5]` (`landing-ux` → "Galería con grilla uniforme"). El componente recibe una prop `baseColors` que no usa, y el campo `label` de cada ítem tampoco se renderiza.

`app/page.tsx` es un Server Component `force-dynamic` que carga el catálogo con `getPublicCatalog()` y, si falla, usa `getStaticCatalogFallback()`. El CMS sigue patrones estables: rutas admin con `requireAdminSession()` (`lib/catalog/require-admin.ts`), validación zod, mensajes de error genéricos en español, hooks TanStack Query + Axios en `app/admin/(protected)/hooks/`, query keys en `lib/<dominio>/query-keys.ts`, páginas con header estándar (`SidebarTrigger` + título) y paneles en `app/admin/(protected)/components/`.

Estado relevante:

- `@dnd-kit/core` 6.3, `@dnd-kit/sortable` 10 y `@dnd-kit/utilities` ya están en `package.json` pero **no se usan** en el código.
- `@vercel/blob` **no** está instalado. `.env` ya define `BLOB_STORE_ID` y `BLOB_READ_WRITE_TOKEN`; `lib/env.ts` todavía no los valida. El Blob store de TikkiGuau es **uno solo, compartido** entre producción y desarrollo (no es posible un store por entorno por ahora) y es **privado** (verificado en la tarea 1.3: `put()` con `access: 'public'` falla con "Cannot use public access on a private store"; el acceso directo a la URL de un blob privado devuelve 403). Ver decisión 14.
- Los deployments **Preview** apuntan a la base de datos de desarrollo.
- `DATABASE_URL` local apunta al branch **Development** de Neon. Antecedente (`wholesale-orders`): en esta máquina `prisma migrate dev/deploy` termina sin aplicar cambios; se usó `prisma migrate diff` + SQL manual + registro en `_prisma_migrations`.
- `lib/prisma.ts` usa `PrismaNeon({ connectionString })` (Pool por WebSocket), compatible con transacciones interactivas. El proyecto todavía no usa `$transaction`.
- Vitest ya está configurado (`npm run test`) con tests de lógica pura en `lib/wholesale/`.

## Goals / Non-Goals

**Goals:**

- Melizza administra la galería sin deploy: reemplazar, agregar, quitar, pausar, alt y orden por drag & drop.
- La web nunca muestra filas incompletas (de 3 en desktop) ni estados intermedios (guardado atómico).
- Subidas de imágenes de cámara (varios MB) sin chocar con el límite de 4,5 MB del body de las funciones de Vercel.
- No acumular archivos huérfanos en Vercel Blob y no mezclar archivos entre desarrollo y producción.
- Cero cambios visibles en el primer deploy (seed con las seis imágenes actuales) y respaldo estático ante fallas.
- Lógica de negocio (validación de grilla, plan de guardado, borrador) en funciones puras testeadas con Vitest.

**Non-Goals:**

- Recorte/edición de imágenes, compresión previa, punto focal, lightbox, títulos visibles, múltiples galerías, biblioteca de medios, más de 12 imágenes activas (un eventual carrusel dinámico sería otro change) (ver `proposal.md`).
- Administrar otras imágenes del sitio (Hero, testimonios, OG).
- Modificar `tikkiguau-tiendas`.

## Decisions

### 1. Modelo de datos: tabla `gallery_images` aislada

```prisma
model GalleryImage {
  id        String   @id @default(cuid())
  url       String
  pathname  String   @unique
  altText   String?  @db.VarChar(150)
  isActive  Boolean  @default(true)
  sortOrder Int
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([isActive, sortOrder])
  @@map("gallery_images")
}
```

- `pathname` se guarda además de `url` porque es la clave para borrar en Vercel Blob, para validar el prefijo del entorno y para impedir duplicados (`@unique`).
- `sortOrder` **no** es `@unique` en BD: un reordenamiento actualiza todas las filas dentro de la transacción y una restricción única fallaría en los intercambios intermedios. La unicidad y continuidad (0..n-1) la garantiza `PUT /api/gallery`, que reescribe todas las posiciones.
- `isActive` permite **pausar** una imagen sin eliminarla (archivo y fila se conservan). Sigue el patrón `isActive`/`sortOrder` del catálogo.
- **Orden al pausar/reactivar (confirmado):** al pausar, la imagen **se mueve al final** de la lista del borrador (después de activas y pausadas). Al **reactivar**, se inserta al **final del bloque de activas** (justo antes de la primera pausada); Melizza puede reordenar después con drag & drop. Al guardar, el `sortOrder` persistido refleja ese arreglo (convención recomendada: activas primero, pausadas al final; el servidor acepta cualquier orden en el `PUT` pero el CMS normaliza con el reducer).
- La regla de filas de 3 se evalúa solo sobre las **activas**; el total (activas + pausadas) se limita a **18**.
- Sin `width`/`height`: todas las celdas usan `fill` + `aspect-[4/5]`, por lo que `next/image` no necesita dimensiones intrínsecas.

**Alternativas descartadas:** guardar la galería como JSON en una fila de ajustes (contradice la regla del proyecto de evitar JSON para datos editables); reutilizar tablas de catálogo (dominio distinto).

### 2. Subida de cliente a Vercel Blob (`@vercel/blob/client`)

**Decisión:** el navegador sube el archivo directamente a Vercel Blob con `upload()` de `@vercel/blob/client`, usando `handleUploadUrl: '/api/gallery/upload'`. La ruta usa `handleUpload()` de `@vercel/blob`:

- El cliente llama `upload(pathname, file, { access: 'private', handleUploadUrl, ... })` (store privado, decisión 14).
- `onBeforeGenerateToken(pathname)`: verifica la sesión con `requireAdminSession()` (si no hay sesión, lanza y responde 401), valida que `pathname` empiece con el prefijo del entorno (decisión 5) y devuelve `allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp']`, `maximumSizeInBytes: 10 MB` y `addRandomSuffix: true`.
- `onUploadCompleted`: no persiste nada (solo log). La escritura en BD ocurre en "Guardar cambios". Este callback no llega en `localhost` (Vercel no puede alcanzarlo), por eso el flujo no depende de él.
- El CMS valida tipo/tamaño antes de subir (mismas constantes que el token) y muestra progreso con `onUploadProgress`.

**Por qué:** las fotos de celular/cámara suelen superar 4,5 MB, el límite de body de las funciones de Vercel; una subida a través de la API (`put()` en el servidor) fallaría en producción con archivos grandes. La subida de cliente además no consume tiempo de función.

**Alternativas descartadas:** subida por API con `put()` (límite de 4,5 MB); comprimir en el navegador para entrar en ese límite (agrega complejidad; descartado por decisión: sin compresión ni redimensionamiento previo); persistir en `onUploadCompleted` (no funciona en local y obliga a manejar estados "subida pero no publicada" en BD).

### 3. Borrador local + guardado atómico con `PUT /api/gallery`

**Decisión:** el CMS trabaja sobre un borrador en memoria y guarda la galería **completa** en una sola llamada:

```ts
// PUT /api/gallery
type SaveGalleryPayload = {
  images: Array<{
    id?: string          // ausente = imagen nueva
    url: string
    pathname: string
    altText: string | null
    isActive: boolean
  }>                     // el índice del arreglo es el sortOrder
}
```

El servidor:

1. Valida con zod (`lib/gallery/schemas.ts`): imágenes **activas** múltiplo de 3 entre 3 y 12, total ≤ 18, alt ≤ 150 (trim; vacío → `null`), sin `pathname` ni `id` repetidos.
2. Lee las filas actuales y calcula el plan con la función pura `planGallerySave(current, incoming)` (`lib/gallery/plan-gallery-save.ts`): `toCreate`, `toUpdate`, `toDelete` y `blobPathnamesToDelete` (archivos de filas quitadas + archivos anteriores de filas reemplazadas). Rechaza `id` inexistentes.
3. Valida la propiedad de cada URL nueva o cambiada (decisión 5).
4. Aplica el plan en `prisma.$transaction` (borrar quitadas, actualizar existentes con `sortOrder = índice`, crear nuevas).
5. Tras el commit, borra los archivos viejos con `del()` (mejor esfuerzo, solo con prefijo del entorno; errores a `console.error`).
6. Responde la galería resultante.

**Por qué:** la regla de filas de 3 hace imposible publicar cambios uno por uno (agregar una imagen dejaría una fila incompleta). Un único `PUT` hace trivial la regla, el orden y la atomicidad, y el drag & drop no necesita un endpoint de reordenamiento aparte. El volumen (≤ 12 filas) es despreciable.

**Alternativas descartadas:** CRUD por imagen (`POST`/`PATCH`/`DELETE` como emojis) + endpoint de reorden: la web vería estados intermedios y la regla de 3 debería resolverse "mostrando solo filas completas", ocultando imágenes sin aviso. Borradores persistidos en BD (columna `status`): más complejidad sin pedido de negocio.

**Concurrencia:** solo Melizza accede al CMS; se acepta "última escritura gana", sin control de versión (decisión confirmada).

### 4. Regla de la grilla

- Constantes en `lib/gallery/constants.ts`: `GALLERY_COLUMNS = 3`, `GALLERY_MIN_IMAGES = 3`, `GALLERY_MAX_IMAGES = 12` (activas), `GALLERY_MAX_TOTAL_IMAGES = 18` (activas + pausadas), `GALLERY_ALT_TEXT_MAX_LENGTH = 150`, `GALLERY_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024`, `GALLERY_ALLOWED_CONTENT_TYPES`, `GALLERY_DEFAULT_ALT_TEXT = 'Diseño personalizado de TikkiGuau'`.
- Función pura `evaluateGalleryLayout({ activeCount, totalCount })` (`lib/gallery/gallery-layout.ts`) → `{ isValid, completeRows, missingToCompleteRow, extraOverCompleteRow, pausedCount, canAddMore, remainingActiveSlots, remainingTotalSlots }`. La usan el CMS (contador, habilitación de botones, mensajes) y el schema zod del servidor, para que cliente y servidor apliquen exactamente la misma regla. Cupo para agregar = `min(12 − activas, 18 − total)`.
- **Mobile (2 columnas), opción D (confirmada):** con cantidades múltiplo de 3 impares (3, 9) la última fila de mobile tendría una sola imagen. En lugar de ocultarla, esa **última imagen ocupa toda la fila** (`col-span-2`) con la misma altura que las demás celdas, es decir `aspect-[8/5]` (el doble de ancho a igual alto que `aspect-[4/5]`), y vuelve a `col-span-1 aspect-[4/5]` desde `lg`. Se implementa en `GallerySection` con `isLast && count % 2 === 1` → `col-span-2 aspect-[8/5] lg:col-span-1 lg:aspect-[4/5]`. Trade-off asumido: es una excepción visual menor a la grilla uniforme, y esa imagen se recorta más (formato panorámico 8:5) en mobile; el texto de recomendaciones y la miniatura 4:5 del CMS orientan a Melizza.

### 14. Store privado: lectura mediante una ruta proxy (ajuste confirmado tras la tarea 1.3)

El store es privado, por lo que ninguna URL de Vercel Blob es legible desde el navegador ni desde `next/image`. En lugar de crear un store público se mantiene el privado y se sirven las imágenes por una ruta propia:

- Todas las operaciones usan `access: 'private'` (`put()` en el seed, `upload()` de cliente, `handleUpload()`, `get()`).
- `GET /api/gallery/media/[...pathname]` (**pública**, sin sesión): acepta solo `pathname` que empiece con `gallery/` y tenga extensión de imagen permitida; lee el blob con `get(pathname, { access: 'private' })` y responde el stream con `Content-Type` del blob y `Cache-Control: public, max-age=31536000, immutable` (los nombres llevan sufijo aleatorio, así que un archivo nunca cambia de contenido). 404 si no existe. No consulta la base de datos para poder previsualizar en el CMS subidas aún no publicadas.
- La **URL pública** de una imagen (la que usan la home, `next/image` y el CMS) es siempre `/api/gallery/media/<pathname>` (función pura `getGalleryImagePublicUrl(pathname)` en `lib/gallery/blob-storage.ts`). `GalleryImageDto.url` y `PublicGalleryImage.url` contienen esa ruta; la columna `url` de la BD guarda la URL real del blob (privada) y sigue validándose con `isOwnedGalleryBlob`.
- Host del store: `<id>.private.blob.vercel-storage.com`, con `<id>` = `BLOB_STORE_ID` sin el prefijo `store_` y en minúsculas (verificado: `store_Ziz6Uj3oNSRC4wah` → `ziz6uj3onsrc4wah`).
- `next.config.ts` **no** necesita `remotePatterns`: las imágenes son locales (`/api/gallery/media/...`) y Vercel Image Optimization las optimiza y cachea.
- Trade-off: la home depende de que la función del proxy lea el blob (solo en el primer pedido de cada imagen; luego lo sirven la caché de Image Optimization y el CDN).

### 5. Prefijo por entorno y validación de URLs propias

- `lib/gallery/blob-storage.ts` centraliza el acceso a Vercel Blob:
  - `getGalleryPathPrefix()` → `gallery/<entorno>/`, donde `<entorno>` = `GALLERY_STORAGE_ENV` (override opcional) ?? (`VERCEL_ENV === 'production'` ? `'production'` : `'development'`). Dos prefijos: producción usa `gallery/production/`; **local y Preview usan `gallery/development/`**, en coherencia con que ambos apuntan a la base de datos de desarrollo. Los scripts locales que operan sobre producción (seed) definen `GALLERY_STORAGE_ENV=production` solo para la sesión.
  - Como el store es único y compartido, el prefijo es la **única** barrera entre entornos: toda operación de borrado y validación pasa por este módulo.
  - `isOwnedGalleryBlob(url, pathname)`: `https:`, host = host del store privado (`<id>.private.blob.vercel-storage.com`, derivado de `BLOB_STORE_ID`; formato verificado en la tarea 1.3, ver decisión 14), `new URL(url).pathname === '/' + pathname` y `pathname.startsWith(getGalleryPathPrefix())`.
  - `deleteGalleryBlobs(pathnames)`: filtra por prefijo del entorno y llama `del()`; nunca lanza.
- El prefijo de subida lo entrega `GET /api/gallery` (`uploadPathPrefix`), porque el cliente elige el `pathname` al llamar `upload()`; el servidor lo vuelve a validar en el token y al guardar.
- **Riesgo cubierto:** si el branch de desarrollo de Neon se recrea desde producción, las filas copiadas apuntan a `gallery/production/`; desde desarrollo nunca se borrarán esos archivos (filtro de prefijo) aunque se quiten de la galería de desarrollo.

### 6. Limpieza de archivos

| Situación | Cuándo se borra el archivo | Cómo |
|-----------|---------------------------|------|
| Imagen publicada quitada o reemplazada | Después de guardar | `PUT /api/gallery` → `deleteGalleryBlobs` |
| Subida del borrador quitada o reemplazada antes de guardar | En el momento | `DELETE /api/gallery/upload` `{ pathname }` |
| "Descartar cambios" | Al confirmar | `DELETE` por cada subida no publicada |
| Imagen pausada | Nunca (se conserva el archivo) | — |
| Pestaña cerrada con subidas sin guardar | No se borra (huérfano) | Follow-up: script de limpieza (fuera de este change) |

`DELETE /api/gallery/upload` exige sesión, valida prefijo del entorno y responde 409 si el `pathname` está publicado en `gallery_images`.

### 7. API

| Ruta | Método | Auth | Descripción |
|------|--------|------|-------------|
| `/api/gallery` | GET | admin | `{ images: GalleryImageDto[], uploadPathPrefix }` (activas y pausadas) ordenado por `sortOrder` |
| `/api/gallery` | PUT | admin | Reemplazo completo (decisión 3) |
| `/api/gallery/upload` | POST | admin (en `onBeforeGenerateToken`) | Token de subida de cliente (decisión 2) |
| `/api/gallery/upload` | DELETE | admin | Descarta una subida no publicada (decisión 6) |
| `/api/gallery/media/[...pathname]` | GET | pública | Sirve el archivo del Blob privado (decisión 14) |

- Mismo estilo que `app/api/wholesale/*`: `req.json()` en `try/catch` → 400 "Datos inválidos"; `safeParse` → 400 con el primer mensaje; operaciones de BD en `try/catch` → 500 genérico ("No se pudo guardar la galería"); 503 si falta `BLOB_READ_WRITE_TOKEN` en las rutas que usan Blob.
- No hay endpoint público de listado: la home lee directo de Prisma desde el Server Component (igual criterio que `/mayorista`). El único endpoint público es el proxy de archivos (decisión 14).

### 8. Estructura de código

```
prisma/schema.prisma                    → modelo GalleryImage
prisma/seed-gallery.ts                  → seedGallery(prisma) idempotente
prisma/seed-gallery-cli.ts              → npm run seed:gallery (imprime BD y prefijo destino)
types/gallery.ts                        → GalleryImageDto, PublicGalleryImage, SaveGalleryPayload, GalleryLayoutEvaluation
lib/gallery/constants.ts
lib/gallery/gallery-layout.ts (+ .test.ts)
lib/gallery/plan-gallery-save.ts (+ .test.ts)
lib/gallery/schemas.ts (+ .test.ts)     → saveGallerySchema, discardUploadSchema, validateGalleryFile
lib/gallery/blob-storage.ts (+ .test.ts para isOwnedGalleryBlob / prefijo)
lib/gallery/mappers.ts                  → Prisma ↔ DTO
lib/gallery/get-public-gallery.ts       → lectura para la home
lib/gallery/static-fallback.ts          → las seis imágenes actuales
lib/gallery/query-keys.ts               → ['gallery', 'images']
lib/gallery/gallery-draft-reducer.ts (+ .test.ts)
app/api/gallery/route.ts                → GET, PUT
app/api/gallery/upload/route.ts         → POST, DELETE
app/api/gallery/media/[...pathname]/route.ts → GET público (proxy del Blob privado)
app/admin/(protected)/hooks/use-gallery-images.ts   → useGalleryImages, useSaveGallery
app/admin/(protected)/hooks/use-gallery-upload.ts   → useGalleryUpload, useDiscardGalleryUpload
app/admin/(protected)/hooks/use-gallery-draft.ts    → useReducer + beforeunload
app/admin/(protected)/galeria/page.tsx
app/admin/(protected)/components/gallery-manager-panel.tsx
app/admin/(protected)/components/gallery-sortable-grid.tsx
app/admin/(protected)/components/gallery-image-card.tsx
app/admin/(protected)/components/gallery-layout-status.tsx
```

### 9. Estado del borrador en el CMS

**Decisión (excepción confirmada):** `useReducer` con un reducer puro (`gallery-draft-reducer.ts`) en lugar de react-hook-form.

```ts
type GalleryDraftImage = {
  draftId: string                 // id estable para dnd-kit: id de BD o crypto.randomUUID()
  id: string | null               // null = imagen nueva
  url: string | null              // null mientras sube
  pathname: string | null
  previewUrl: string              // URL.createObjectURL durante la subida, luego url
  altText: string
  isActive: boolean
  uploadStatus: 'idle' | 'uploading' | 'failed'
  uploadProgress: number          // 0–100
}
```

Acciones: `loaded`, `imagesAdded`, `uploadProgressed`, `uploadSucceeded`, `uploadFailed`, `replaceStarted`, `imageRemoved`, `activeToggled` (al pausar → `arrayMove` al final; al reactivar → insertar al final del bloque de activas), `altTextChanged`, `imageMoved` (usa `arrayMove` de `@dnd-kit/sortable`), `reset`. Selectores: `isDirty` (comparación con lo publicado, incluido `isActive` y orden), `hasPendingUploads`, `selectLayout` (cuenta activas y total y delega en `evaluateGalleryLayout`), `toSavePayload`, `getUnpublishedPathnames`. Las imágenes nuevas entran con `isActive = true` al final de las activas (antes de la primera pausada); reemplazar conserva `isActive` y `altText`.

**Por qué:** el estado mezcla subidas asíncronas con progreso, reemplazos y reordenamiento; un reducer puro es más simple de testear que `useFieldArray` + estado paralelo de subidas. La validación igualmente usa zod (`saveGallerySchema`) antes de enviar, compartida con el servidor. Se aparta de la convención "formularios con react-hook-form" del proyecto; la excepción fue confirmada.

Se liberan los `objectURL` con `URL.revokeObjectURL` al terminar la subida o quitar la imagen.

### 10. UI del CMS (`/admin/galeria`)

- Header estándar: "Sitio web · Galería".
- Barra superior (`gallery-layout-status.tsx`): "9 activas · 3 filas completas · 2 pausadas" o el aviso de fila incompleta / máximo / mínimo; botones **Agregar imágenes** (input `file` múltiple, `accept="image/jpeg,image/png,image/webp"`, deshabilitado sin cupo), **Descartar cambios** (confirmación) y **Guardar cambios** (deshabilitado si no hay cambios, si las activas no son válidas, si hay subidas en curso o fallidas, o si un alt excede el máximo).
- **Texto de recomendaciones** (`gallery-upload-tips.tsx`, visible junto al botón de agregar y en la acción Reemplazar), con textos en español: "Preferí imágenes WebP (también podés usar JPG o PNG). Que sean livianas: idealmente menos de 1 MB (máximo 10 MB). No superes los 2000 px de lado mayor. Las fotos verticales con proporción 4:5 se ven completas; la web recorta cada foto a esa proporción, centrada." Los valores 1 MB, 2000 px y 4:5 son recomendaciones, no validaciones (confirmados).
- Grilla de 3 columnas: por convención del borrador las **activas** van primero y las **pausadas** al final (el reducer las envía ahí al pausar). Las activas muestran su número de posición pública (1, 2, 3…); las pausadas, atenuadas con "Pausada" y sin número. Opcional: separador visual "Pausadas" antes del bloque inferior. La barra superior indica cuántas faltan para completar la fila.
- Tarjeta (`gallery-image-card.tsx`): miniatura `aspect-[4/5]` con `object-cover`, número de posición, insignia "Nueva"/"Reemplazada"/"Pausada", manija de arrastre (`GripVerticalIcon`, único punto de arrastre para no interferir con inputs y botones), interruptor **"Visible en la web"** (`Switch` existente), `Input` de alt con contador `n/150` y ayuda, botones **Reemplazar** y **Quitar** (confirmación si está publicada; el texto aclara que elimina el archivo y que "Pausar" lo conserva), progreso o error con "Reintentar".
- **dnd-kit:** `DndContext` con `closestCenter`, `SortableContext` con `rectSortingStrategy`, sensores `PointerSensor` (distancia de activación 5 px), `TouchSensor` (demora 200 ms, tolerancia 5 px) y `KeyboardSensor` con `sortableKeyboardCoordinates`; `DragOverlay` para la vista durante el arrastre; anuncios de accesibilidad en español (`accessibility.announcements`).
- Feedback con `sonner`; aviso `beforeunload` si `isDirty`.
- Sidebar: nuevo grupo **"Sitio web"** con el ítem **"Galería"** (`ImagesIcon`) (ubicación confirmada).

### 11. Consumo público

- `getPublicGallery()` → `PublicGalleryImage[] = { url, altText }[]` solo con `isActive = true`, ordenado por `sortOrder`.
- `app/page.tsx` carga catálogo y galería en paralelo (`Promise.all` de dos `load*` con `try/catch` independientes). Galería con error o sin imágenes activas → `getStaticGalleryFallback()`.
- `GallerySection` recibe `images: PublicGalleryImage[]`; se eliminan la constante `ITEMS`, el campo `label` y la prop sin uso `baseColors`. `key` = `url`. Alt = `altText ?? GALLERY_DEFAULT_ALT_TEXT`. Regla mobile de la decisión 4 (última imagen a ancho completo si la cantidad es impar). Se mantiene `group-hover:scale-105` sin lightbox (decisión confirmada).
- `PublicGalleryImage.url` es la ruta del proxy (decisión 14); no se necesita `images.remotePatterns` en `next.config.ts`. Vercel Image Optimization sirve WebP/AVIF redimensionado (`sizes` sin cambios).
- No hace falta invalidar caché: la home es `force-dynamic`.

### 12. Seed inicial

`seedGallery(prisma)`:

1. Si `gallery_images` tiene filas, no hace nada (no pisa lo editado por Melizza).
2. Si no, sube con `put()` las seis imágenes de `public/images/` al prefijo del entorno (`addRandomSuffix: true`, `access: 'private'`, `contentType: 'image/webp'`) y crea las filas (todas `isActive = true`) en el orden actual y con los **mismos textos alternativos actuales** de `GallerySection.tsx` (decisión confirmada: no se corrigen en el seed; Melizza puede editarlos luego desde el CMS).
3. Si una subida falla, aborta sin crear filas; los archivos ya subidos se borran (mejor esfuerzo).

Se ejecuta con `npm run seed:gallery` (no se integra en `npm run seed` para no requerir el token de Blob al crear el admin). Los archivos de `public/images/` se conservan como respaldo estático.

Alt que se siembran (copia fiel de los actuales): `vamos_argentina.webp` → "Collar personalizado"; `lola.webp` → "Collares personalizados con emojis"; `oreo.webp` → "Correa personalizada con letras"; `pet_livery.webp` → "¡Vamos Argentina! Collar personalizado de Argentina"; `collares.webp` y `mora.webp` → "Empaque personalizado de productos de TikkiGuau". El orden es el actual del arreglo `ITEMS`.

### 13. Variables de entorno

- `lib/env.ts`: `BLOB_READ_WRITE_TOKEN` y `BLOB_STORE_ID` opcionales (la app arranca sin ellas); `GALLERY_STORAGE_ENV` opcional (`'production' | 'development'`). Helper `isGalleryStorageConfigured()`.
- `.env.example`: nueva sección "Vercel Blob (galería)" con instrucciones de conexión del store en Vercel y la explicación de los prefijos.
- Vercel: el store único debe estar conectado a los entornos Production, Preview y Development (verificar `BLOB_READ_WRITE_TOKEN` en cada uno). Preview comparte prefijo `gallery/development/`.

## Risks / Trade-offs

| Riesgo | Mitigación |
|--------|------------|
| Archivos huérfanos (pestaña cerrada tras subir sin guardar) | Volumen bajo (≤ 10 MB por archivo, uso esporádico); borrado inmediato en quitar/reemplazar/descartar; script de limpieza como follow-up |
| Borrar en desarrollo/Preview archivos de producción (store único compartido) | Prefijo por entorno + filtro en toda eliminación + validación de propiedad al guardar + tests de `blob-storage` |
| Fotos HEIC de iPhone rechazadas | Mensaje claro; Melizza sube desde la PC; conversión fuera de alcance |
| Fotos muy pesadas lentas en la web | `next/image` sirve versiones optimizadas; texto de recomendaciones (WebP, liviana, ≤ 2000 px); sin compresión previa por decisión |
| Cuota/costo de Vercel Blob e Image Optimization | ≤ 12 activas y ≤ 18 en total; monitorear uso en el dashboard de Vercel |
| Última imagen a ancho completo en mobile se recorta más (8:5) | Trade-off aceptado (opción D); solo ocurre con cantidad impar; las recomendaciones sugieren fotos con sujeto centrado |
| Pausadas acumulan archivos en Blob | Tope total de 18 imágenes; "Quitar" elimina el archivo |
| Falla de `del()` tras guardar | Mejor esfuerzo con log; el guardado no se revierte; los huérfanos son inofensivos |
| `$transaction` es nuevo en el proyecto con el adapter Neon | Tarea de verificación explícita en desarrollo (2.4); alternativa: `$transaction([...])` en lote, que no requiere transacción interactiva |
| Recorte 4:5 automático corta partes importantes de fotos apaisadas | Miniatura del CMS con el mismo recorte que la web, para que Melizza lo vea antes de guardar |
| Dos pestañas del CMS guardando a la vez | Solo Melizza accede al CMS; "última escritura gana" (decisión confirmada) |
| `prisma migrate` no aplica en esta máquina | Mismo procedimiento documentado en `wholesale-orders` (diff + SQL manual + registro en `_prisma_migrations`) |
| Alt vacío perjudica accesibilidad/SEO | Alt por defecto genérico + ayuda en el CMS invitando a completarlo |

## Migration Plan

**Desarrollo** (branch Development de Neon, `.env` actual):

1. Instalar `@vercel/blob`; agregar variables a `lib/env.ts` y `.env.example`.
2. Agregar `GalleryImage` a `prisma/schema.prisma`; generar la migración `add_gallery_images` y aplicarla en desarrollo; `npx prisma generate`. Verificar que el SQL solo crea la tabla y sus índices.
3. `npm run seed:gallery` (prefijo `gallery/development/`).
4. Implementar lib, API, hooks, CMS y consumo público; probar el flujo completo.
5. Los deployments Preview (base de desarrollo) usan el mismo prefijo `gallery/development/`; si se prueban allí, la tabla de desarrollo ya está migrada y sembrada.

**Producción** (después de validar en desarrollo):

1. Respaldo/branch de Neon de producción si el plan lo permite.
2. `DATABASE_URL` de producción y `GALLERY_STORAGE_ENV=production` solo en la sesión de terminal (sin editar `.env`); confirmar destino con la salida del CLI.
3. `npx prisma migrate status` → solo `add_gallery_images` pendiente; aplicar (`migrate deploy` o procedimiento manual) y verificar con `prisma migrate diff`.
4. `npm run seed:gallery` → 6 filas en `gallery/production/`.
5. Confirmar en Vercel que `BLOB_READ_WRITE_TOKEN` (y `BLOB_STORE_ID`) están definidos en Production; merge a `main` y deploy.
6. Smoke test: home idéntica a antes; `/admin/galeria` lista las 6 imágenes; un reemplazo de prueba coordinado con Melizza.

**Rollback:** revertir el deploy (la home vuelve al arreglo estático). La tabla y los archivos son inertes para el resto del sistema y para `tikkiguau-tiendas`; no se eliminan en un rollback rápido. Ante una galería mal editada, Melizza la corrige desde el CMS.

## Decisiones confirmadas

Resueltas con Melizza/el equipo antes de implementar (ya reflejadas en proposal, specs y tasks):

1. **Grilla mobile con cantidad impar:** opción D. La última imagen ocupa toda la fila en mobile (`col-span-2`, misma altura que el resto); en desktop sigue siendo una celda de la fila de 3.
2. **Mínimo y máximo:** 3 y 12 imágenes activas. Si Melizza necesita más, se evaluará un carrusel dinámico (otro change).
3. **Formatos y tamaño:** solo JPG/PNG/WebP hasta 10 MB; sin compresión ni redimensionamiento previo. El CMS muestra un texto de recomendaciones (WebP, liviana, resolución acotada).
4. **Blob store:** uno solo, compartido entre producción y desarrollo; separación por prefijos. **Privado** (decisión 14): se mantiene privado y las imágenes se sirven por una ruta proxy.
5. **Preview:** los deployments Preview apuntan a la base de desarrollo, por lo que usan el prefijo `gallery/development/`.
6. **Alt:** el alt por defecto es "Diseño personalizado de TikkiGuau"; el seed mantiene los alt actuales sin corregir.
7. **Ubicación en el CMS:** grupo "Sitio web" → "Galería".
8. **Estado del borrador:** `useReducer` + reducer puro + zod (excepción a react-hook-form aceptada).
9. **Pausar imágenes:** se agrega `isActive`.
10. **Interacción web:** se mantiene el zoom suave al pasar el mouse; sin lightbox.
11. **Huérfanos por pestaña cerrada:** follow-up (fuera de este change).
12. **Edición concurrente:** "última escritura gana" (solo Melizza accede al CMS).
13. **Tope total:** máximo **12 activas** y **18 en total** (activas + pausadas).
14. **Recomendaciones de carga:** WebP preferido, idealmente menos de 1 MB, hasta 2000 px de lado mayor, fotos verticales 4:5 (solo texto de ayuda).
15. **Orden al pausar:** al pausar, la imagen pasa **al final** de la lista; al reactivar, al **final del bloque de activas** (antes de las pausadas).

## Open Questions

_(ninguna pendiente)_