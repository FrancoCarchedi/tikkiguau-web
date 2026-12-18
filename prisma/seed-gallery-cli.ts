import 'dotenv/config'
import { getGalleryPathPrefix, isGalleryStorageConfigured } from '../lib/gallery/blob-storage'
import { prisma } from '../lib/prisma'
import { seedGallery } from './seed-gallery'

function describeTargetDatabase(): string {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) return 'DATABASE_URL no definida'

  const { hostname, pathname } = new URL(databaseUrl)
  return `${hostname}${pathname}`
}

async function main() {
  console.log(`Base de datos destino: ${describeTargetDatabase()}`)
  console.log(`Prefijo de Vercel Blob destino: ${getGalleryPathPrefix()}`)

  if (!isGalleryStorageConfigured()) {
    throw new Error('Falta BLOB_READ_WRITE_TOKEN: no se puede subir la galería a Vercel Blob')
  }

  await seedGallery(prisma)
}

main()
  .catch((error) => {
    console.error('Error al sembrar la galería:', error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
