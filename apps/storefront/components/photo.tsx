import { mediaUrl } from "@fashionos/core";

/** A stored photo that fills its box. The browser picks the small or large copy. */
export function Photo({ photoKey, alt = "", sizes, className = "", eager = false }: {
  photoKey: string; alt?: string; sizes: string; className?: string; eager?: boolean;
}) {
  return (
    <img src={mediaUrl(photoKey, true)} srcSet={`${mediaUrl(photoKey, true)} 600w, ${mediaUrl(photoKey)} 1600w`} sizes={sizes} alt={alt}
      loading={eager ? "eager" : "lazy"} decoding="async" className={`object-cover ${className}`} />
  );
}
