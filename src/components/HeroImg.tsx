import Image from "next/image";
import { heroImage } from "@/lib/dota";

/**
 * Hero portrait (source art is 256×144). `width` is the rendered CSS width;
 * Next serves a resized AVIF/WebP instead of the original PNG.
 */
export function HeroImg({
  short,
  width,
  alt = "",
  className,
  preload,
  quality,
}: {
  short: string;
  width: number;
  alt?: string;
  className?: string;
  preload?: boolean;
  quality?: number;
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
    />
  );
}
