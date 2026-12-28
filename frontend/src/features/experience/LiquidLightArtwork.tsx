import { useState } from "react";

type Props = { alt: string; priority?: boolean; onUnavailable?: () => void };
/** Responsive lossless delivery of the retained artwork, with an original-PNG retry. */
export function LiquidLightArtwork({ alt, priority = false, onUnavailable }: Props) {
  const [png,setPng]=useState(false),[unavailable,setUnavailable]=useState(false);
  if(unavailable)return alt ? <span className="liquid-art-unavailable" role="img" aria-label={alt}>Artwork unavailable</span> : null;
  return <picture>
    {!png && <source type="image/webp" media="(max-width: 760px) and (max-aspect-ratio: 5/8)" srcSet="/renders/liquid-light/hero-portrait-360.webp 360w, /renders/liquid-light/hero-portrait-640.webp 640w" sizes="max(100vw, 62.5svh)" />}
    <img draggable={false} src={png ? "/renders/liquid-light/hero.png" : "/renders/liquid-light/hero.webp"}
      srcSet={png ? undefined : "/renders/liquid-light/hero-768.webp 768w, /renders/liquid-light/hero-1152.webp 1152w, /renders/liquid-light/hero.webp 1536w"}
      sizes={png ? undefined : "max(100vw, 150svh)"} alt={alt} width={1536} height={1024}
      loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"}
      onError={()=>{if(!png)setPng(true);else{setUnavailable(true);onUnavailable?.();}}}/>
  </picture>;
}
