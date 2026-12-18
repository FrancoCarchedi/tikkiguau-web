> Todas las decisiones de negocio están confirmadas (ver "Decisiones confirmadas" en `design.md`). Todo se desarrolla y prueba contra el branch **Development** de Neon (`.env` actual) hasta la sección 10.

## 1. Preparación

- [x] 1.1 Instalar `@vercel/blob` como dependencia (`npm install @vercel/blob`)
- [x] 1.2 Agregar a `lib/env.ts` `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_ID` (opcionales) y `GALLERY_STORAGE_ENV` (enum opcional `production | development`); documentarlas en `.env.example` (sección "Vercel Blob (galería)", explicando el store único compartido y los prefijos por entorno)
- [x] 1.3 Verificar con una subida manual de prueba (`put()` desde un script temporal, bajo `gallery/development/`) el formato real del host del store y su relación con `BLOB_STORE_ID`; borrar el archivo de prueba. **Resultado:** el store es **privado** (`access: 'public'` falla); host `<id>.private.blob.vercel-storage.com` con `<id>` = `BLOB_STORE_ID` sin `store_` y en minúsculas; lectura con `get(pathname, { access: 'private' })`; acceso directo a la URL → 403. Se adoptó la ruta proxy (decisión 14 del design).
- [x] 1.4 Confirmar en el dashboard de Vercel que `BLOB_READ_WRITE_TOKEN` y `BLOB_STORE_ID` están definidos en los entornos Production, Preview y Development (store único compartido); confirmar que Preview usa `DATABASE_URL` de desarrollo

## 2. Prisma schema y migración (depende de 1)

- [x] 2.1 Agregar el modelo `GalleryImage` (`gallery_images`: `id`, `url`, `pathname @unique`, `altText VarChar(150)?`, `isActive @default(true)`, `sortOrder`, fechas, `@@index([isActive, sortOrder])`) en `prisma/schema.prisma`, sin relaciones con modelos existentes
- [x] 2.2 Generar la migración `add_gallery_images` y aplicarla en desarrollo (si `prisma migrate dev` no aplica cambios en esta máquina: `prisma migrate diff` + SQL manual en transacción + registro en `_prisma_migrations` con checksum sha256, como en `wholesale-orders`); ejecutar `npx prisma generate`
- [x] 2.3 Verificar que `migration.sql` solo contiene `CREATE TABLE "gallery_images"` y sus índices (sin `ALTER` sobre tablas existentes) y que `prisma migrate diff` contra desarrollo queda vacío
- [x] 2.4 Verificar en desarrollo que `prisma.$transaction(async (tx) => ...)` funciona con `PrismaNeon` (script temporal); si no, usar `$transaction([...])` en lote en la tarea 5.3

## 3. Tipos y lógica pura (depende de 2)

- [x] 3.1 Crear `types/gallery.ts`: `GalleryImageDto` (con `isActive`), `PublicGalleryImage`, `SaveGalleryPayload`, `SaveGalleryImageInput` (con `isActive`), `GalleryLayoutEvaluation`, `GalleryAdminResponse` (`images` + `uploadPathPrefix`)
- [x] 3.2 Crear `lib/gallery/constants.ts` (columnas, mínimo 3, máximo 12 activas, máximo 18 en total, alt 150, 10 MB, tipos permitidos, alt por defecto, textos de recomendaciones de carga confirmados)
- [x] 3.3 Crear `lib/gallery/gallery-layout.ts` con `evaluateGalleryLayout({ activeCount, totalCount })` y tests Vitest: 0, 3, 7, 9, 12, 13 activas; total 18 y 19; faltantes/sobrantes para completar fila; `pausedCount`; cupo para agregar = `min(12 − activas, 18 − total)`
- [x] 3.4 Crear `lib/gallery/schemas.ts` (zod): `saveGallerySchema` (activas múltiplo de 3 vía `evaluateGalleryLayout`, total ≤ 18, `isActive` booleano, alt con trim y vacío → `null`, sin `id`/`pathname` duplicados), `discardGalleryUploadSchema` y `validateGalleryFile(file)` (tipo y tamaño); tests de cada regla con mensajes en español
- [x] 3.5 Crear `lib/gallery/plan-gallery-save.ts` con `planGallerySave(current, incoming)` y tests: solo reorden, alta, baja, reemplazo (archivo viejo a borrar), alt editado, pausa/reactivación (sin borrar archivo), `id` inexistente rechazado, posiciones 0..n-1
- [x] 3.6 Crear `lib/gallery/blob-storage.ts`: `getGalleryPathPrefix()` (`GALLERY_STORAGE_ENV` ?? producción solo si `VERCEL_ENV === 'production'`, si no `development`), `isOwnedGalleryBlob(url, pathname)`, `deleteGalleryBlobs(pathnames)` (filtra por prefijo, nunca lanza, registra errores) e `isGalleryStorageConfigured()`; tests de prefijo (producción / local / Preview / override), de URLs ajenas, de otro entorno o incoherentes con el `pathname`, y de que nunca borra fuera del prefijo
- [x] 3.7 Crear `lib/gallery/mappers.ts` (Prisma → `GalleryImageDto` / `PublicGalleryImage`) y `lib/gallery/query-keys.ts` (`['gallery', 'images']`)
- [x] 3.8 Verificación: `npm run test` y `npx tsc --noEmit` sin errores

## 4. Seed inicial (depende de 2 y 3.6)

- [x] 4.1 Crear `prisma/seed-gallery.ts` con `seedGallery(prisma)`: si la tabla tiene filas no hace nada; si no, sube las seis imágenes de `public/images/` con `put()` al prefijo del entorno y crea las filas (`isActive = true`) con el orden y los **mismos alt actuales** de `GallerySection.tsx` (`vamos_argentina`, `lola`, `oreo`, `pet_livery`, `collares`, `mora`); si una subida falla, aborta sin crear filas y borra lo subido
- [x] 4.2 Crear `prisma/seed-gallery-cli.ts` (imprime host/base destino y prefijo de Blob, igual que `seed-wholesale-cli.ts`) y el script `seed:gallery` en `package.json`
- [x] 4.3 Ejecutar `npm run seed:gallery` en desarrollo; verificar 6 filas activas en `gallery_images` y 6 archivos bajo `gallery/development/`; re-ejecutar y confirmar que no duplica

## 5. API de administración (depende de 3)

- [x] 5.1 Crear `app/api/gallery/route.ts` `GET`: `requireAdminSession()`, filas (activas y pausadas) ordenadas por `sortOrder` + `uploadPathPrefix`; 500 genérico ante error de BD
- [x] 5.2 Crear `app/api/gallery/upload/route.ts` `POST` con `handleUpload()`: sesión verificada en `onBeforeGenerateToken`, validación de prefijo del `pathname`, `allowedContentTypes`, `maximumSizeInBytes`, `addRandomSuffix: true`; `onUploadCompleted` solo registra; 503 si falta el token
- [x] 5.3 Agregar `PUT` en `app/api/gallery/route.ts`: parseo seguro del body, `saveGallerySchema`, `planGallerySave`, `isOwnedGalleryBlob` para imágenes nuevas o reemplazadas, transacción (borrar, actualizar posiciones/alt/url/`isActive`, crear), `deleteGalleryBlobs` después del commit solo para quitadas o reemplazadas (nunca pausadas), respuesta con la galería resultante; 400/500 con mensajes en español sin exponer errores de Prisma
- [x] 5.4 Agregar `DELETE` en `app/api/gallery/upload/route.ts`: sesión, `discardGalleryUploadSchema`, prefijo del entorno, 409 si el `pathname` está en `gallery_images` (publicado, activo o pausado), `del()`
- [x] 5.6 Crear `app/api/gallery/media/[...pathname]/route.ts` `GET` público (decisión 14): valida prefijo `gallery/` y extensión permitida, `get(pathname, { access: 'private' })`, responde el stream con `Content-Type` y `Cache-Control: public, max-age=31536000, immutable`; 404 si no existe o no es de la galería; 503 si falta el token
- [x] 5.5 Verificación manual: 401 sin sesión en las cuatro operaciones; `PUT` con 5 activas, 19 en total, alt de 151 caracteres, URL externa, URL con prefijo de otro entorno o `id` inexistente devuelve 400 sin cambios en BD; `PUT` con 9 activas + 2 pausadas es válido; `DELETE` de una imagen publicada o pausada devuelve 409

## 6. Hooks TanStack Query y estado del borrador (depende de 5)

- [x] 6.1 Crear `app/admin/(protected)/hooks/use-gallery-images.ts`: `useGalleryImages` (query) y `useSaveGallery` (mutation `PUT`, invalida `['gallery', 'images']`)
- [x] 6.2 Crear `app/admin/(protected)/hooks/use-gallery-upload.ts`: `useGalleryUpload` (envuelve `upload()` de `@vercel/blob/client` con `handleUploadUrl`, `onUploadProgress` y validación previa con `validateGalleryFile`; sin compresión ni redimensionamiento) y `useDiscardGalleryUpload` (mutation `DELETE`)
- [x] 6.3 Crear `lib/gallery/gallery-draft-reducer.ts` (acciones y selectores de la decisión 9 del design, incluyendo `activeToggled` con movimiento al final al pausar y al final de activas al reactivar) con tests: agregar (entra activa antes de pausadas), progreso, éxito, falla, reemplazo, quitar, pausar (reorden al final), reactivar (última activa), alt, mover (`arrayMove`), reset, `isDirty`, `hasPendingUploads`, `toSavePayload`, `getUnpublishedPathnames`
- [x] 6.4 Crear `app/admin/(protected)/hooks/use-gallery-draft.ts`: `useReducer` con el reducer, sincronización con los datos publicados, liberación de `objectURL`, aviso `beforeunload` si hay cambios sin guardar

## 7. UI de administración (depende de 6)

- [x] 7.1 Agregar en `components/admin/admin-sidebar.tsx` el grupo "Sitio web" con el ítem "Galería" (`ImagesIcon`, `/admin/galeria`)
- [x] 7.2 Crear `app/admin/(protected)/galeria/page.tsx` con el header estándar ("Sitio web · Galería"), mismo patrón que `catalogo/emojis/page.tsx`
- [x] 7.3 Crear `app/admin/(protected)/components/gallery-upload-tips.tsx` con el texto de recomendaciones (WebP preferido, idealmente menos de 1 MB, hasta 2000 px de lado mayor, fotos verticales 4:5, máximo 10 MB) usando las constantes de `lib/gallery/constants.ts`
- [x] 7.4 Crear `app/admin/(protected)/components/gallery-layout-status.tsx`: contador "N activas · N filas completas · N pausadas", aviso de fila incompleta / máximo / mínimo / tope total 18, botones "Agregar imágenes" (input múltiple con `accept`, deshabilitado sin cupo), "Descartar cambios" (con confirmación) y "Guardar cambios" (reglas de habilitación del design); incluye `gallery-upload-tips`
- [x] 7.5 Crear `app/admin/(protected)/components/gallery-image-card.tsx`: miniatura 4:5 con `object-cover`, posición pública (solo activas), insignias "Nueva"/"Reemplazada"/"Pausada" (atenuada), manija de arrastre, `Switch` "Visible en la web", alt con contador y ayuda, "Reemplazar" (con las recomendaciones), "Quitar" (confirmación si está publicada), progreso, error y "Reintentar"
- [x] 7.6 Crear `app/admin/(protected)/components/gallery-sortable-grid.tsx` con dnd-kit: `DndContext` (`closestCenter`), `SortableContext` (`rectSortingStrategy`), sensores puntero/táctil/teclado, `DragOverlay`, anuncios en español; grilla de 3 columnas con separador opcional "Pausadas" antes del bloque inferior
- [x] 7.7 Crear `app/admin/(protected)/components/gallery-manager-panel.tsx`: compone estado, grilla y barra; agrega/reemplaza/quita llamando a subida o descarte según corresponda; guarda con `useSaveGallery` y feedback `sonner`; estados de carga (`Skeleton`) y error
- [x] 7.8 Verificación manual en desarrollo: reemplazar, agregar varias, quitar, pausar (la imagen salta al final) y reactivar (pasa al final de activas), editar alt, reordenar con mouse/táctil/teclado; contador y bloqueo con 7 activas o al pausar una de 9; 9 activas + 2 pausadas permite guardar; máximo de 12 activas y tope de 18 en total; formato y tamaño inválidos; recomendaciones visibles; descartar cambios; aviso al salir; guardar y recargar confirma persistencia y limpieza de blobs en quitar/reemplazar

## 8. Consumo público (depende de 3 y 4)

- [x] 8.1 Verificar que `next/image` optimiza correctamente las rutas locales `/api/gallery/media/...` (no se agregan `remotePatterns`; ver decisión 14)
- [x] 8.2 Crear `lib/gallery/get-public-gallery.ts` (solo `isActive = true`, orden `sortOrder` entre activas) y `lib/gallery/static-fallback.ts` (las seis imágenes actuales de `public/images/` con sus alt)
- [x] 8.3 En `app/page.tsx`, cargar galería y catálogo en paralelo con `try/catch` independientes; galería con error o sin imágenes activas → respaldo estático
- [x] 8.4 Refactorizar `components/web/GallerySection.tsx`: prop `images: PublicGalleryImage[]`, eliminar `ITEMS`, `label` y `baseColors`; alt por defecto; última celda ancha en mobile si cantidad impar (`col-span-2 aspect-[8/5] lg:col-span-1 lg:aspect-[4/5]`); zoom en hover sin lightbox
- [x] 8.5 Verificación manual: home tras el seed; cambios del CMS; pausadas ocultas; 9 activas en desktop/mobile; 12 activas sin celda ancha; respaldo estático; `/_next/image`

## 9. Cierre y no regresión

- [x] 9.1 Smoke test: home, `/disenar`, `/mayorista`, `/admin`, catálogo y mayorista en CMS sin cambios
- [x] 9.2 Revisión: sin `any`, `npm run test`, `npm run lint`, `npm run build`
- [x] 9.3 Actualizar `docs/DOCUMENTATION.md` y `openspec/config.yaml`
- [x] 9.4 `openspec validate cms-gallery-management --strict` sin errores

## 10. Puesta en producción (después de validar en desarrollo)

- [x] 10.1 Respaldo previo de la base de producción en Neon si el plan lo permite
- [x] 10.2 Sesión con `DATABASE_URL` de producción y `GALLERY_STORAGE_ENV=production` (sin editar `.env`); confirmar destino con `npm run seed:gallery`
- [x] 10.3 `npx prisma migrate status` → solo `add_gallery_images` pendiente
- [x] 10.4 Aplicar migración y verificar con `prisma migrate diff`
- [x] 10.5 `npm run seed:gallery` en producción (`gallery/production/`); no tocar `gallery/development/`
- [x] 10.6 Tokens de Blob en Vercel Production confirmados; commit y push en `develop` hechos (el PR y merge a `main` los hace el equipo manualmente)
- [x] 10.8 Rollback: si algo falla tras el deploy, revertir al deployment anterior en Vercel; la tabla `gallery_images` queda sin uso e inofensiva
- [x] 10.9 Archivar change y actualizar roadmap

## 11. Follow-ups (fuera de este change)

- Script `scripts/cleanup-gallery-blobs.ts` para huérfanos por pestaña cerrada
- Carrusel dinámico si Melizza necesita más de 12 imágenes activas