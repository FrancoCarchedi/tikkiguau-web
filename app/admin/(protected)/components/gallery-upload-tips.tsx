import { InfoIcon } from 'lucide-react'
import { GALLERY_UPLOAD_TIPS } from '@/lib/gallery/constants'

export function GalleryUploadTips() {
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <span className="font-medium text-foreground">Recomendaciones para subir fotos: </span>
        {GALLERY_UPLOAD_TIPS.join(' ')}
      </p>
    </div>
  )
}
