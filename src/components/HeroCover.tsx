import Image from "next/image";
import { heroRender } from "@/lib/dota";

/**
 * Stand-in cover for an article whose feed gives no usable image: the art of the
 * hero it's about, over a dark backdrop. Fills its positioned parent.
 */
export function HeroCover({
  short,
  name,
  sizes,
  preload,
}: {
  short: string;
  name: string;
  sizes: string;
  preload?: boolean;
}) {
  return (
    <div className="hero-cover" aria-hidden>
      <Image
        src={heroRender(short, "png")}
        alt=""
        fill
        sizes={sizes}
        quality={75}
        preload={preload}
        className="hero-cover__art"
      />
      <span className="hero-cover__name">{name}</span>
    </div>
  );
}
