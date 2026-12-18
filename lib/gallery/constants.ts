export const GALLERY_COLUMNS = 3
export const GALLERY_MIN_IMAGES = 3
/** Máximo de imágenes activas (4 filas de 3). */
export const GALLERY_MAX_IMAGES = 12
/** Máximo entre activas y pausadas. */
export const GALLERY_MAX_TOTAL_IMAGES = 18

export const GALLERY_ALT_TEXT_MAX_LENGTH = 150
export const GALLERY_DEFAULT_ALT_TEXT = 'Diseño personalizado de TikkiGuau'

export const GALLERY_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
export const GALLERY_MAX_FILE_SIZE_MB = 10
export const GALLERY_ALLOWED_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const GALLERY_ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const

/** Raíz de todas las rutas de la galería dentro del Blob store compartido. */
export const GALLERY_PATH_ROOT = 'gallery/'
/** Ruta pública (proxy) con la que se muestran las imágenes del Blob privado. */
export const GALLERY_MEDIA_ROUTE_PREFIX = '/api/gallery/media/'

const GALLERY_RECOMMENDED_FILE_SIZE_MB = 1
const GALLERY_RECOMMENDED_MAX_DIMENSION_PX = 2000
const GALLERY_RECOMMENDED_ASPECT_RATIO = '4:5'

export const GALLERY_UPLOAD_TIPS: readonly string[] = [
  'Preferí imágenes WebP (también podés usar JPG o PNG).',
  `Que sean livianas: idealmente menos de ${GALLERY_RECOMMENDED_FILE_SIZE_MB} MB (máximo ${GALLERY_MAX_FILE_SIZE_MB} MB).`,
  `No superes los ${GALLERY_RECOMMENDED_MAX_DIMENSION_PX} px de lado mayor.`,
  `Las fotos verticales con proporción ${GALLERY_RECOMMENDED_ASPECT_RATIO} se ven completas; la web recorta cada foto a esa proporción, centrada.`,
]
