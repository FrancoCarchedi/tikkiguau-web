'use client'

import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type ScreenReaderInstructions,
} from '@dnd-kit/core'
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { getPublicPosition, type GalleryDraftState } from '@/lib/gallery/gallery-draft-reducer'
import {
  GalleryImageCard,
  type GalleryImageCardProps,
  type GalleryImageOrigin,
} from './gallery-image-card'

type CardActions = Pick<
  GalleryImageCardProps,
  | 'onToggleActive'
  | 'onAltTextChange'
  | 'onReplace'
  | 'onRemove'
  | 'onRetry'
  | 'onCancelReplacement'
>

type GallerySortableGridProps = CardActions & {
  state: GalleryDraftState
  isSaving: boolean
  onMove: (activeDraftId: string, overDraftId: string) => void
}

const SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    'Para reordenar una imagen, presioná Espacio, movela con las flechas y presioná Espacio otra vez para soltarla. Escape cancela.',
}

function SortableGalleryCard({
  cardProps,
}: {
  cardProps: Omit<GalleryImageCardProps, 'dragHandleAttributes' | 'dragHandleListeners'>
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cardProps.image.draftId,
  })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'z-10 opacity-40' : undefined}
    >
      <GalleryImageCard
        {...cardProps}
        dragHandleAttributes={attributes}
        dragHandleListeners={listeners}
      />
    </div>
  )
}

export function GallerySortableGrid({
  state,
  isSaving,
  onMove,
  ...cardActions
}: GallerySortableGridProps) {
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const draftIds = useMemo(() => state.images.map((image) => image.draftId), [state.images])
  const publishedPathnameById = useMemo(
    () => new Map(state.published.map((image) => [image.id, image.pathname])),
    [state.published]
  )

  function getOrigin(image: GalleryDraftState['images'][number]): GalleryImageOrigin {
    if (image.id === null) return 'new'
    return publishedPathnameById.get(image.id) === image.pathname ? 'published' : 'replaced'
  }

  function getPositionLabel(draftId: string): string {
    return `posición ${draftIds.indexOf(draftId) + 1} de ${draftIds.length}`
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Levantaste la imagen en ${getPositionLabel(String(active.id))}.`,
    onDragOver: ({ over }) => (over ? `La imagen está sobre la ${getPositionLabel(String(over.id))}.` : undefined),
    onDragEnd: ({ over }) =>
      over ? `Soltaste la imagen en la ${getPositionLabel(String(over.id))}.` : 'Soltaste la imagen sin moverla.',
    onDragCancel: () => 'Reordenamiento cancelado.',
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveDraftId(String(event.active.id))
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveDraftId(null)
    if (over && active.id !== over.id) onMove(String(active.id), String(over.id))
  }

  const activeImage = state.images.find((image) => image.draftId === activeDraftId)
  const firstPausedIndex = state.images.findIndex((image) => !image.isActive)

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveDraftId(null)}
    >
      <SortableContext items={draftIds} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(22rem,1fr))] gap-3">
          {state.images.map((image, index) => (
            <FragmentWithSeparator
              key={image.draftId}
              showPausedSeparator={index === firstPausedIndex}
            >
              <SortableGalleryCard
                cardProps={{
                  ...cardActions,
                  image,
                  isSaving,
                  position: getPublicPosition(state, image.draftId),
                  origin: getOrigin(image),
                }}
              />
            </FragmentWithSeparator>
          ))}
        </div>
      </SortableContext>

      <DragOverlay>
        {activeImage ? (
          <div className="w-96">
            <GalleryImageCard
              image={activeImage}
              isSaving={isSaving}
              position={getPublicPosition(state, activeImage.draftId)}
              origin={getOrigin(activeImage)}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function FragmentWithSeparator({
  showPausedSeparator,
  children,
}: {
  showPausedSeparator: boolean
  children: React.ReactNode
}) {
  return (
    <>
      {showPausedSeparator && (
        <div className="col-span-full flex items-center gap-3 pt-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Pausadas (no se muestran en la web)
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>
      )}
      {children}
    </>
  )
}
