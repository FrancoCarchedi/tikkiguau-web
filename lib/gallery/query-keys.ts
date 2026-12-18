export const galleryQueryKeys = {
  all: ['gallery'] as const,
  images: ['gallery', 'images'] as const,
}

export function invalidateGalleryQueries(queryClient: {
  invalidateQueries: (opts: { queryKey: readonly string[] }) => void
}) {
  queryClient.invalidateQueries({ queryKey: galleryQueryKeys.all })
}
