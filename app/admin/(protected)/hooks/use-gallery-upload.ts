import { upload } from '@vercel/blob/client'
import { useMutation } from '@tanstack/react-query'
import axios, { type AxiosError } from 'axios'
import { sanitizeGalleryFileName } from '@/lib/gallery/blob-paths'
import { validateGalleryFile } from '@/lib/gallery/schemas'

const UPLOAD_ROUTE = '/api/gallery/upload'

export type GalleryUploadVariables = {
  file: File
  uploadPathPrefix: string
  onProgress: (percentage: number) => void
}

export type GalleryUploadResult = {
  blobUrl: string
  pathname: string
}

export class GalleryUploadError extends Error {}

/** Sube el archivo tal cual (sin compresión ni redimensionamiento) directo a Vercel Blob. */
async function uploadGalleryFile({
  file,
  uploadPathPrefix,
  onProgress,
}: GalleryUploadVariables): Promise<GalleryUploadResult> {
  const validationMessage = validateGalleryFile(file)
  if (validationMessage) throw new GalleryUploadError(validationMessage)

  try {
    const blob = await upload(`${uploadPathPrefix}${sanitizeGalleryFileName(file.name)}`, file, {
      access: 'private',
      handleUploadUrl: UPLOAD_ROUTE,
      contentType: file.type,
      onUploadProgress: ({ percentage }) => onProgress(Math.round(percentage)),
    })
    return { blobUrl: blob.url, pathname: blob.pathname }
  } catch {
    throw new GalleryUploadError('No se pudo subir la imagen. Intentá de nuevo')
  }
}

async function discardGalleryUpload(pathname: string): Promise<void> {
  await axios.delete(UPLOAD_ROUTE, { data: { pathname } })
}

export function useGalleryUpload() {
  return useMutation<GalleryUploadResult, GalleryUploadError, GalleryUploadVariables>({
    mutationFn: uploadGalleryFile,
  })
}

export function useDiscardGalleryUpload() {
  return useMutation<void, AxiosError, string>({
    mutationFn: discardGalleryUpload,
  })
}
