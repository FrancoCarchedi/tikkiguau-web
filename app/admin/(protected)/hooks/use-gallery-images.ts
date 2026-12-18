import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios, { type AxiosError } from 'axios'
import { galleryQueryKeys } from '@/lib/gallery/query-keys'
import type { GalleryAdminResponse, SaveGalleryPayload } from '@/types/gallery'

async function fetchGalleryImages(): Promise<GalleryAdminResponse> {
  const { data } = await axios.get<GalleryAdminResponse>('/api/gallery')
  return data
}

async function saveGallery(payload: SaveGalleryPayload): Promise<GalleryAdminResponse> {
  const { data } = await axios.put<GalleryAdminResponse>('/api/gallery', payload)
  return data
}

export function useGalleryImages() {
  return useQuery<GalleryAdminResponse>({
    queryKey: galleryQueryKeys.images,
    queryFn: fetchGalleryImages,
    // El borrador local se sincroniza con lo publicado: no se refresca solo mientras se edita.
    refetchOnWindowFocus: false,
  })
}

export function useSaveGallery() {
  const queryClient = useQueryClient()
  return useMutation<GalleryAdminResponse, AxiosError, SaveGalleryPayload>({
    mutationFn: saveGallery,
    onSuccess: (saved) => queryClient.setQueryData(galleryQueryKeys.images, saved),
  })
}
