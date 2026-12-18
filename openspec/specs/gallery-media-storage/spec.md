# gallery-media-storage Specification

## Purpose

Almacenamiento, subida, lectura y limpieza de imágenes de la galería en Vercel Blob.

## Requirements

### Requirement: Subida directa a Vercel Blob autorizada por el servidor (admin)

Las imágenes de la galería SHALL subirse directamente desde el navegador del CMS a Vercel Blob (subida de cliente), sin que el archivo atraviese una función del servidor. El navegador MUST obtener un token de subida de corta duración desde `POST /api/gallery/upload`, que MUST exigir sesión de administrador y MUST restringir en el token los tipos de contenido permitidos, el tamaño máximo y el prefijo de ruta de la galería del entorno. Los archivos MUST guardarse en el Blob store **privado** del proyecto (`access: 'private'`) con un sufijo aleatorio en el nombre para evitar colisiones y sobrescrituras.

#### Scenario: Subida autorizada

- **WHEN** un administrador con sesión sube una imagen JPEG válida
- **THEN** el archivo queda en Vercel Blob bajo el prefijo de galería del entorno y el CMS recibe su URL de blob y su `pathname`

#### Scenario: Sin sesión

- **WHEN** se solicita un token a `POST /api/gallery/upload` sin sesión
- **THEN** la respuesta es 401 y no se genera ningún token

#### Scenario: Progreso de carga

- **WHEN** se está subiendo una imagen
- **THEN** el CMS muestra el progreso sobre la miniatura y bloquea "Guardar cambios" hasta que todas las subidas terminen

### Requirement: Tipos y tamaño de archivo permitidos

El sistema SHALL aceptar solo imágenes **JPEG, PNG y WebP** de hasta **10 MB** por archivo. El CMS MUST validar tipo y tamaño antes de iniciar la subida y mostrar un mensaje claro en español; el token de subida MUST imponer las mismas restricciones para que no puedan saltearse desde el cliente. Los archivos MUST subirse sin compresión ni redimensionamiento previo en el navegador.

#### Scenario: Formato no permitido

- **WHEN** el administrador selecciona un archivo HEIC, GIF o PDF
- **THEN** el CMS informa "Formato no permitido: usá JPG, PNG o WebP" y no lo sube

#### Scenario: Archivo demasiado grande

- **WHEN** el administrador selecciona una imagen de 15 MB
- **THEN** el CMS informa que supera los 10 MB y no la sube

#### Scenario: Restricción en el token

- **WHEN** alguien intenta subir con un token válido un archivo de tipo o tamaño no permitido
- **THEN** Vercel Blob rechaza la subida

### Requirement: Validación de URLs propias al guardar

Al guardar la galería, el servidor SHALL aceptar únicamente imágenes cuyo host corresponda al Blob store privado del proyecto y cuyo `pathname` comience con el prefijo de galería del entorno actual, y MUST verificar que la URL y el `pathname` sean coherentes entre sí. Esto impide referenciar imágenes externas o de otro entorno.

#### Scenario: Imagen externa

- **WHEN** el guardado incluye `https://ejemplo.com/foto.jpg`
- **THEN** el servidor responde 400 y no guarda

#### Scenario: Imagen de otro entorno

- **WHEN** en desarrollo el guardado incluye una URL con el prefijo de galería de producción
- **THEN** el servidor responde 400 y no guarda

### Requirement: Lectura pública de las imágenes mediante ruta proxy

Como el Blob store es privado, el sistema SHALL servir las imágenes de la galería mediante `GET /api/gallery/media/[...pathname]`, ruta **pública** (sin sesión) que MUST aceptar únicamente `pathname` que comiencen con `gallery/` y tengan extensión de imagen permitida, leer el archivo del Blob privado con las credenciales del servidor y responderlo con su `Content-Type` y `Cache-Control: public, max-age=31536000, immutable`. Las URLs públicas de las imágenes (home, CMS) MUST ser siempre esta ruta; las URLs reales del blob MUST NOT exponerse al navegador como fuente de imagen.

#### Scenario: Imagen publicada

- **WHEN** un visitante carga la home con una imagen de la galería
- **THEN** la imagen se obtiene desde `/api/gallery/media/<pathname>` (a través de `next/image`) y se muestra correctamente

#### Scenario: Pathname fuera de la galería

- **WHEN** se solicita `/api/gallery/media/otra-carpeta/archivo.webp`
- **THEN** la API responde 404 y no lee el Blob

#### Scenario: Archivo inexistente

- **WHEN** se solicita un `pathname` de galería que no existe en el Blob
- **THEN** la API responde 404

### Requirement: Limpieza de archivos que dejan de usarse

Después de un guardado exitoso, el sistema SHALL eliminar de Vercel Blob los archivos de las imágenes quitadas o reemplazadas; las imágenes **pausadas** MUST conservar su archivo. La eliminación MUST ejecutarse después de confirmar la transacción en la base de datos, MUST ser de mejor esfuerzo (un fallo se registra en el log del servidor pero no revierte ni hace fallar el guardado) y MUST limitarse a archivos con el prefijo de galería del entorno actual. Las imágenes subidas en el borrador y descartadas antes de guardar (quitadas, reemplazadas otra vez o al pulsar "Descartar cambios") MUST eliminarse mediante `DELETE /api/gallery/upload`, que exige sesión de administrador y MUST negarse a borrar archivos que estén referenciados en la galería publicada.

#### Scenario: Reemplazo guardado

- **WHEN** se guarda una galería donde la imagen X fue reemplazada por Y
- **THEN** el archivo de X se elimina de Vercel Blob y el de Y queda referenciado

#### Scenario: Pausar no elimina

- **WHEN** se guarda una galería donde la imagen X pasó a estar pausada
- **THEN** el archivo de X permanece en Vercel Blob y la fila conserva su URL

#### Scenario: Falla al eliminar

- **WHEN** Vercel Blob no responde al eliminar un archivo viejo
- **THEN** el guardado se informa como exitoso y el error queda registrado en el log del servidor

#### Scenario: Descartar subida no guardada

- **WHEN** el administrador sube una imagen nueva y luego pulsa "Descartar cambios"
- **THEN** el CMS solicita eliminar ese archivo y Vercel Blob deja de almacenarlo

#### Scenario: Protección de imágenes publicadas

- **WHEN** se llama a `DELETE /api/gallery/upload` con el `pathname` de una imagen publicada
- **THEN** la API responde 409 y no elimina el archivo

### Requirement: Separación de archivos por entorno

TikkiGuau cuenta con **un único Blob store** compartido por todos los entornos. Los archivos de la galería SHALL guardarse bajo un prefijo de ruta por entorno: `gallery/production/` para el despliegue de producción y `gallery/development/` para desarrollo local y para los deployments Preview (que usan la base de datos de desarrollo). El prefijo MUST derivarse del entorno de ejecución y poder forzarse con la variable opcional `GALLERY_STORAGE_ENV` (para scripts locales que operan sobre producción). Ninguna operación de un entorno MUST poder eliminar ni referenciar archivos del prefijo de otro entorno.

#### Scenario: Borrado en desarrollo

- **WHEN** en desarrollo se quita una imagen y se guarda
- **THEN** solo se elimina el archivo del prefijo de desarrollo y los archivos de producción no se ven afectados

#### Scenario: Deployment Preview

- **WHEN** un deployment Preview sube una imagen
- **THEN** el archivo se guarda bajo `gallery/development/`, igual que en local, coherente con la base de datos de desarrollo que usa

#### Scenario: Seed local contra producción

- **WHEN** se ejecuta el seed de galería con `GALLERY_STORAGE_ENV=production`
- **THEN** los archivos se suben bajo `gallery/production/`

### Requirement: Configuración de credenciales

El sistema SHALL leer el token de Vercel Blob desde `BLOB_READ_WRITE_TOKEN`, validado en `lib/env.ts` como opcional en build. Si falta, las operaciones de subida y eliminación MUST responder con un error controlado en español (HTTP 503) y la home MUST seguir funcionando con normalidad.

#### Scenario: Token ausente

- **WHEN** `BLOB_READ_WRITE_TOKEN` no está definido y un administrador intenta subir una imagen
- **THEN** la API responde 503 con "El almacenamiento de imágenes no está configurado" y la home sigue mostrando la galería publicada
