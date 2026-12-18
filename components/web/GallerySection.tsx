import Image from "next/image";
import { GALLERY_DEFAULT_ALT_TEXT } from "@/lib/gallery/constants";
import type { PublicGalleryImage } from "@/types/gallery";

type GalleryCellProps = PublicGalleryImage & {
  /** En mobile (2 columnas) una última imagen suelta ocupa toda la fila, con la misma altura que el resto. */
  isFullWidthOnMobile: boolean;
};

function GalleryCell({ url, altText, isFullWidthOnMobile }: GalleryCellProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl group ${
        isFullWidthOnMobile
          ? "col-span-2 aspect-[8/5] lg:col-span-1 lg:aspect-[4/5]"
          : "aspect-[4/5]"
      }`}
    >
      <Image
        src={url}
        alt={altText ?? GALLERY_DEFAULT_ALT_TEXT}
        fill
        className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
        sizes="(max-width: 1024px) 50vw, 33vw"
      />
    </div>
  );
}

export default function GallerySection({
  images,
}: {
  images: PublicGalleryImage[];
}) {
  const hasOddCount = images.length % 2 === 1;

  return (
    <section id="galeria" className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-left md:text-center mb-16">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-zinc-900 tracking-tight mb-4">
            Únicos como tu mascota
          </h2>
          <p className="text-zinc-500 max-w-xl mx-auto">
            Cada diseño es una combinación irrepetible de colores, letras y
            emojis.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {images.map((image, index) => (
            <GalleryCell
              key={image.url}
              {...image}
              isFullWidthOnMobile={hasOddCount && index === images.length - 1}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
