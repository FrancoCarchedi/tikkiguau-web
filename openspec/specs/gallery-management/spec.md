# gallery-management Specification

## Purpose

Gestión de la galería de la home desde el CMS (modelo, edición, reglas de filas, API).

## Requirements

### Requirement: Modelo de datos de la galería

El sistema SHALL persistir las imágenes de la galería en la tabla nueva `gallery_images` (sin claves foráneas a tablas existentes) con: identificador, URL del archivo en Vercel Blob (store privado; la URL pública de visualización se deriva del `pathname` y apunta a la ruta proxy de la galería), `pathname` único del archivo en Vercel Blob, texto alternativo opcional (`altText`, hasta 150 caracteres), estado `isActive` (por defecto `true`), posición (`sortOrder`, entero ≥ 0) y fechas de creación y actualización. El orden de visualización MUST ser `sortOrder` ascendente. En el CMS el borrador MUST mantener las imágenes **activas primero** y las **pausadas al final** (ver requirement de pausar).

#### Scenario: Orden persistido

- **GIVEN** una galería guardada con las imágenes A, B, C en ese orden
- **WHEN** se consulta la galería
- **THEN** las imágenes se devuelven con `sortOrder` 0, 1 y 2 respectivamente

#### Scenario: Alt opcional

- **WHEN** se guarda una imagen sin texto alternativo
- **THEN** el registro queda con `altText` nulo y la galería se guarda igual

#### Scenario: Imagen nueva activa

- **WHEN** se agrega una imagen nueva
- **THEN** se crea con `isActive = true`

### Requirement: Acceso a la galería en el CMS (admin)

El CMS SHALL ofrecer la página **Galería** en `/admin/galeria`, dentro del grupo "Sitio web" de la barra lateral, accesible solo con sesión de administrador. La página MUST mostrar todas las imágenes (activas y pausadas) en su orden actual, en una grilla de 3 columnas, con miniatura (recorte 4:5 igual al de la web), número de posición pública (solo en las activas), indicador "Pausada" en las pausadas, campo de texto alternativo y acciones por imagen.

#### Scenario: Ver la galería publicada

- **WHEN** un administrador entra a `/admin/galeria`
- **THEN** ve primero las imágenes activas en el orden de la home y, debajo, las pausadas atenuadas sin número de posición

#### Scenario: Sin sesión

- **WHEN** un usuario sin sesión intenta entrar a `/admin/galeria`
- **THEN** es redirigido a `/admin/sign-in`

### Requirement: Edición local con guardado atómico (admin)

Todas las modificaciones de la galería en el CMS (reemplazar, agregar, quitar, pausar/activar, editar alt, reordenar) SHALL aplicarse primero sobre un **borrador local**, sin afectar la web. La web MUST cambiar únicamente cuando el administrador pulsa **"Guardar cambios"**, que envía la galería completa en una sola operación atómica: o se aplican todos los cambios o ninguno. El CMS MUST ofrecer **"Descartar cambios"** para volver al estado publicado y MUST advertir antes de abandonar la página si hay cambios sin guardar.

#### Scenario: Cambios sin guardar no afectan la web

- **GIVEN** un administrador que reordenó imágenes y quitó una, sin guardar
- **WHEN** un visitante carga la home
- **THEN** ve la galería tal como estaba publicada

#### Scenario: Guardado exitoso

- **WHEN** el administrador pulsa "Guardar cambios" con una galería válida
- **THEN** el sistema persiste el nuevo conjunto, estados y orden, muestra una confirmación y la home refleja los cambios en la siguiente carga

#### Scenario: Falla al guardar

- **WHEN** el guardado falla por un error del servidor
- **THEN** la galería publicada no cambia, el borrador se conserva en la página y se muestra un mensaje de error en español

#### Scenario: Descartar cambios

- **WHEN** el administrador pulsa "Descartar cambios" y confirma
- **THEN** el borrador vuelve exactamente a la galería publicada

#### Scenario: Salir con cambios pendientes

- **WHEN** el administrador intenta cerrar la pestaña o navegar fuera con cambios sin guardar
- **THEN** el navegador solicita confirmación antes de salir

### Requirement: Filas completas de 3 imágenes activas (admin)

La galería publicada SHALL tener siempre una cantidad de imágenes **activas múltiplo de 3**, con un mínimo de 3 y un máximo de 12 (4 filas). El total de imágenes (activas y pausadas) MUST ser como máximo 18. El CMS MUST indicar en todo momento la cantidad de imágenes activas, las filas completas, cuántas imágenes faltan o sobran para completar la fila y cuántas están pausadas, y MUST deshabilitar "Guardar cambios" mientras la cantidad de activas no sea válida. El servidor MUST rechazar con HTTP 400 cualquier guardado que incumpla estas reglas.

#### Scenario: Fila incompleta al agregar

- **GIVEN** una galería con 6 imágenes activas
- **WHEN** el administrador agrega 1 imagen al borrador
- **THEN** el CMS indica "7 imágenes activas · agregá 2 más o quitá/pausá 1 para completar la fila" y "Guardar cambios" queda deshabilitado

#### Scenario: Fila incompleta al pausar

- **GIVEN** una galería con 9 imágenes activas
- **WHEN** el administrador pausa 1 imagen
- **THEN** el CMS indica 8 activas con fila incompleta y bloquea el guardado hasta completar la fila

#### Scenario: Fila completa

- **WHEN** el borrador tiene 9 imágenes activas
- **THEN** el CMS indica 3 filas completas y permite guardar

#### Scenario: Pausadas no cuentan

- **GIVEN** un borrador con 9 imágenes activas y 2 pausadas
- **WHEN** el administrador revisa el estado
- **THEN** el CMS informa "9 activas · 3 filas completas · 2 pausadas" y permite guardar

#### Scenario: Máximo de activas alcanzado

- **WHEN** el borrador tiene 12 imágenes activas
- **THEN** el botón para agregar imágenes queda deshabilitado con la indicación "Llegaste al máximo de 12 imágenes activas: pausá o quitá una para agregar otra"

#### Scenario: Mínimo

- **WHEN** el borrador queda con menos de 3 imágenes activas
- **THEN** el guardado queda bloqueado con la indicación del mínimo

#### Scenario: Tope total

- **WHEN** el borrador tiene 18 imágenes entre activas y pausadas
- **THEN** el botón para agregar imágenes queda deshabilitado indicando que debe quitar alguna imagen (en especial pausadas)

#### Scenario: Validación en servidor

- **WHEN** se envía a la API un guardado con 5 imágenes activas
- **THEN** la API responde 400 con un mensaje en español y no modifica la galería

### Requirement: Pausar y reactivar imágenes (admin)

El administrador SHALL poder **pausar** una imagen (interruptor "Visible en la web") para ocultarla de la web sin eliminarla, y **reactivarla** más tarde. Pausar MUST conservar el archivo en Vercel Blob y el texto alternativo. Al pausar, el CMS MUST **mover la imagen al final** de la lista del borrador (después de activas y pausadas). Al reactivar, MUST moverla al **final del bloque de activas** (justo antes de la primera pausada), sin posición histórica automática. El cambio MUST quedar pendiente hasta "Guardar cambios".

#### Scenario: Pausar una imagen

- **GIVEN** una galería con 12 imágenes activas
- **WHEN** el administrador pausa la imagen en la posición 2 y guarda
- **THEN** la web muestra 9 imágenes activas, la imagen pausada aparece al final del listado del CMS con su archivo intacto y ya no se muestra en la web

#### Scenario: Pausar mueve al final

- **GIVEN** un borrador con 9 imágenes activas en orden A…I
- **WHEN** el administrador pausa la imagen C
- **THEN** el orden del borrador pasa a A, B, D…I, C (C al final) antes de guardar

#### Scenario: Reactivar al final de las activas

- **GIVEN** un borrador con 6 activas y 2 pausadas al final
- **WHEN** el administrador reactiva la primera imagen pausada
- **THEN** esa imagen queda como la séptima posición (última activa) y el bloque de pausadas continúa al final

### Requirement: Reemplazar una imagen (admin)

El administrador SHALL poder **reemplazar** una imagen existente por otra subida desde su computadora. El reemplazo MUST conservar la posición, el estado (activa/pausada) y el texto alternativo de la imagen original (editable luego) y MUST quedar pendiente hasta "Guardar cambios".

#### Scenario: Reemplazo conservando posición

- **GIVEN** la imagen en la posición 4 con alt "Collar de Oreo"
- **WHEN** el administrador elige "Reemplazar", sube un archivo válido y guarda
- **THEN** la posición 4 muestra la nueva imagen con alt "Collar de Oreo" y la imagen anterior deja de mostrarse en la web

### Requirement: Agregar y quitar imágenes (admin)

El administrador SHALL poder **agregar** una o varias imágenes nuevas (selección múltiple de archivos), que se suman al final del borrador como activas, y **quitar** cualquier imagen del borrador. Quitar una imagen ya publicada MUST requerir confirmación, MUST hacerse efectivo recién al guardar y MUST eliminar su archivo de Vercel Blob (a diferencia de pausar).

#### Scenario: Agregar varias imágenes

- **WHEN** el administrador selecciona 3 archivos válidos con "Agregar imágenes"
- **THEN** las 3 imágenes se suben, aparecen al final del borrador con su progreso de carga y quedan pendientes de guardar

#### Scenario: Selección que excede el cupo

- **WHEN** el administrador selecciona más archivos de los que admiten el máximo de 12 activas o el tope total de 18
- **THEN** el CMS informa cuántas imágenes puede agregar y no sube ninguna de la selección

#### Scenario: Quitar una imagen publicada

- **WHEN** el administrador quita una imagen publicada y confirma
- **THEN** la imagen desaparece del borrador y deja de mostrarse en la web recién después de guardar

### Requirement: Texto alternativo por imagen (admin)

Cada imagen SHALL tener un campo de **texto alternativo** opcional, de hasta 150 caracteres, con una ayuda que explique que describe la foto para personas con lector de pantalla y para buscadores. Los espacios al inicio y al final MUST recortarse y un texto vacío MUST guardarse como nulo.

#### Scenario: Alt demasiado largo

- **WHEN** el administrador escribe más de 150 caracteres
- **THEN** el CMS muestra un error de validación y no permite guardar hasta corregirlo

#### Scenario: Alt vacío

- **WHEN** el administrador borra el texto alternativo de una imagen y guarda
- **THEN** la imagen queda sin alt propio y la web usa el texto alternativo por defecto

### Requirement: Recomendaciones para subir fotos (admin)

La página de galería SHALL mostrar, junto al botón "Agregar imágenes" y en el diálogo de "Reemplazar", un texto de ayuda con recomendaciones para Melizza: preferir el formato **WebP** (también se aceptan JPG y PNG); usar imágenes **livianas** (idealmente de menos de 1 MB; el máximo permitido es 10 MB); no superar **2000 px** de lado mayor; y preferir fotos **verticales con proporción 4:5**, porque la web recorta cada imagen a esa proporción centrada. El CMS MUST NOT comprimir ni redimensionar las imágenes antes de subirlas.

#### Scenario: Ayuda visible al agregar

- **WHEN** el administrador entra a `/admin/galeria`
- **THEN** ve el texto de recomendaciones cerca del botón "Agregar imágenes" sin necesidad de abrir ningún menú

#### Scenario: Archivo subido sin modificar

- **WHEN** el administrador sube una imagen de 3 MB y 4000 px de ancho
- **THEN** el archivo se sube tal cual (sin compresión ni redimensionamiento) siempre que cumpla tipo y tamaño máximo

### Requirement: Ordenamiento por arrastrar y soltar (admin)

El administrador SHALL poder **reordenar** las imágenes del borrador arrastrándolas y soltándolas en la grilla, con mouse, pantalla táctil y teclado, tanto dentro del bloque de activas como de pausadas. Durante el arrastre MUST verse la posición de destino. El nuevo orden MUST quedar pendiente hasta "Guardar cambios". Las imágenes **activas** publicadas en la web MUST seguir el orden relativo de las activas en el borrador (ignorando las pausadas intercaladas solo si Melizza las arrastró fuera de convención; el flujo normal mantiene activas arriba y pausadas abajo).

#### Scenario: Reordenar con mouse

- **WHEN** el administrador arrastra la imagen de la posición 6 a la posición 1
- **THEN** esa imagen pasa a la posición 1 y las demás se desplazan una posición

#### Scenario: Reordenar con teclado

- **WHEN** el administrador enfoca el control de arrastre de una imagen, pulsa Espacio, mueve con las flechas y vuelve a pulsar Espacio
- **THEN** la imagen queda en la nueva posición

#### Scenario: Orden publicado

- **WHEN** el administrador guarda tras reordenar
- **THEN** la home muestra las imágenes activas en el mismo orden relativo que el borrador

### Requirement: API de administración de la galería (admin)

El sistema SHALL exponer `GET /api/gallery` (lista completa, activas y pausadas, ordenada) y `PUT /api/gallery` (reemplazo completo de la galería). Ambas rutas MUST exigir sesión de administrador (401 sin sesión). `PUT` MUST validar con zod: imágenes activas múltiplo de 3 entre 3 y 12, total de imágenes no mayor a 18, alt de hasta 150 caracteres, `isActive` booleano, que cada imagen existente referida por `id` exista, que cada imagen nueva tenga una URL y un `pathname` de Vercel Blob válidos y propios del entorno, y que no haya imágenes duplicadas. El orden MUST tomarse de la posición en el arreglo enviado. Los errores de base de datos MUST devolverse como mensaje genérico en español, sin exponer detalles.

#### Scenario: Guardado con id inexistente

- **WHEN** el `PUT` incluye un `id` que no existe en `gallery_images`
- **THEN** la API responde 400 y no modifica la galería

#### Scenario: URL ajena

- **WHEN** el `PUT` incluye una imagen cuya URL no pertenece al Blob store del proyecto o al prefijo de galería del entorno
- **THEN** la API responde 400 y no modifica la galería

#### Scenario: Sin sesión

- **WHEN** se llama a `GET` o `PUT /api/gallery` sin sesión
- **THEN** la respuesta es 401

#### Scenario: Error de base de datos

- **WHEN** la transacción falla en la base de datos
- **THEN** la API responde 500 con "No se pudo guardar la galería" y la galería publicada no cambia
