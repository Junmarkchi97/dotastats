import Image from "next/image";
import { heroImage } from "@/lib/dota";

/**
 * Hero portrait (source art is 256×144). `width` is the rendered CSS width;
 * Next serves a resized AVIF/WebP instead of the original PNG.
 *
 * Hovering it opens the hero details popover (HeroPopoverRoot) unless `popover` is
 * false. Pass `focusable` when it isn't inside a link, so keyboard users can open it too.
 */
export function HeroImg({
  short,
  width,
  alt = "",
  className,
  preload,
  quality,
  popover = true,
  focusable,
}: {
  short: string;
  width: number;
  alt?: string;
  className?: string;
  preload?: boolean;
  quality?: number;
  popover?: boolean;
  focusable?: boolean;
}) {
  return (
    <Image
      src={heroImage(short)}
      alt={alt}
      width={width}
      height={Math.round((width * 144) / 256)}
      className={className}
      preload={preload}
      quality={quality}
      data-hero={popover ? short : undefined}
      tabIndex={popover && focusable ? 0 : undefined}
    />
  );
}
