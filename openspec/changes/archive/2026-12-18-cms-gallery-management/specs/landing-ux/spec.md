## MODIFIED Requirements

### Requirement: Galería con grilla uniforme

La sección Galería SHALL renderizar las imágenes **activas** publicadas en el CMS (tabla `gallery_images`, `isActive = true`), en orden `sortOrder` ascendente, con su texto alternativo. Si una imagen no tiene texto alternativo, MUST usarse el texto por defecto "Diseño personalizado de TikkiGuau". Las celdas MUST tener el mismo tamaño visual usando `aspect-[4/5]` y `object-cover`, servidas con `next/image` (optimización y tamaños responsivos), y MUST mantener el zoom suave al pasar el mouse, sin ampliación al hacer clic. En mobile MUST usar 2 columnas; en desktop large MUST usar 3 columnas, donde todas las filas quedan completas porque la cantidad de imágenes activas publicada es múltiplo de 3. No MUST haber celdas spanning múltiples filas/columnas ni aspect ratios distintos por ítem, con una única excepción: en mobile, si la cantidad de imágenes es impar, la **última** imagen MUST ocupar las dos columnas de su fila, con la misma altura que el resto de las celdas (proporción `aspect-[8/5]`), y en desktop large MUST volver a ocupar una sola celda `aspect-[4/5]`. Si la galería no puede leerse de la base de datos o no tiene imágenes activas, la sección MUST mostrar las seis imágenes estáticas de respaldo de `public/images/`.

#### Scenario: Grilla mobile

- **WHEN** el usuario ve la galería en un teléfono con una cantidad par de imágenes
- **THEN** observa una grilla de 2 columnas con celdas del mismo alto relativo

#### Scenario: Sin espacios vacíos por mosaico

- **WHEN** se renderiza la galería en cualquier breakpoint
- **THEN** no quedan huecos irregulares propios de un layout mosaic irregular

#### Scenario: Contenido administrado desde el CMS

- **GIVEN** Melizza publicó 9 imágenes activas en un orden y con alt definidos
- **WHEN** un visitante carga la home en desktop
- **THEN** ve 3 filas completas de 3 imágenes, en ese orden y con esos textos alternativos

#### Scenario: Imágenes pausadas

- **GIVEN** una galería con 9 imágenes activas y 2 pausadas
- **WHEN** un visitante carga la home
- **THEN** ve solo las 9 activas y ninguna de las pausadas

#### Scenario: Cantidad impar en mobile

- **GIVEN** una galería publicada de 9 imágenes activas
- **WHEN** un visitante la ve en un teléfono
- **THEN** ve 4 filas de 2 imágenes y una novena imagen a ancho completo en la última fila, con la misma altura que las demás celdas

#### Scenario: Misma galería en desktop

- **GIVEN** la galería de 9 imágenes del escenario anterior
- **WHEN** un visitante la ve en desktop large
- **THEN** la novena imagen ocupa una sola celda `aspect-[4/5]` en la tercera fila de 3

#### Scenario: Imagen sin alt

- **WHEN** una imagen publicada no tiene texto alternativo
- **THEN** se renderiza con alt "Diseño personalizado de TikkiGuau"

#### Scenario: Respaldo ante error

- **WHEN** la consulta de la galería a la base de datos falla
- **THEN** la home se renderiza igual y la galería muestra las seis imágenes estáticas actuales

#### Scenario: Respaldo sin imágenes activas

- **WHEN** todas las imágenes de la galería están pausadas
- **THEN** la home muestra las seis imágenes estáticas de respaldo
