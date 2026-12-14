"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { tmdbImage } from "@/lib/format";
import type { TitleLogo } from "@/lib/types";

type Props = {
  logo: TitleLogo | null | undefined;
  title: string;
  // CSS height for the logo, e.g. "clamp(64px, 11vw, 150px)".
  height: string;
  // Widest the logo may get, in px; wide logos shrink in height to stay inside it.
  maxWidth: number;
  size?: "w300" | "w500";
  // Extra room under the logo, in px: artwork reads as heavier than text, so it needs more
  // space from the lines below. Not applied to the text fallback.
  spaceBelow?: number;
  // Shown instead when there's no logo or it fails to load: the text title.
  fallback: React.ReactNode;
};

// Average brightness (0–1) of a logo's visible pixels, or null if it can't be read
// (the image host refused cross-origin access).
function brightness(img: HTMLImageElement): number | null {
  const w = 64;
  const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const { data } = ctx.getImageData(0, 0, w, h);
    let sum = 0;
    let weight = 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      if (a < 0.5) continue;
      sum += ((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255) * a;
      weight += a;
    }
    return weight ? sum / weight : null;
  } catch {
    return null;
  }
}

// A film's official title logo. Some are black lettering made for light posters, which would
// vanish on this dark site, so a dark logo is rendered white.
export function TitleArt({ logo, title, height, maxWidth, size = "w500", spaceBelow = 0, fallback }: Props) {
  const src = logo ? tmdbImage(logo.path, size) : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [dark, setDark] = useState<{ src: string; dark: boolean } | null>(null);

  useEffect(() => {
    if (!src) return;
    // A separate cross-origin copy to measure; the visible image loads normally, so a host
    // without CORS headers still shows the logo, just unmeasured.
    const probe = new window.Image();
    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      const b = brightness(probe);
      if (b !== null) setDark({ src, dark: b < 0.28 });
    };
    probe.src = src;
    return () => {
      probe.onload = null;
    };
  }, [src]);

  if (!src || !logo || failedSrc === src) return <>{fallback}</>;
  const isDark = dark?.src === src && dark.dark;
  return (
    <Image
      src={src}
      alt={title}
      width={Math.round(200 * logo.ratio)}
      height={200}
      onError={() => setFailedSrc(src)}
      style={{
        height: `min(${height}, ${Math.round(maxWidth / logo.ratio)}px, calc(88vw / ${logo.ratio}))`,
        width: "auto",
        maxWidth: "100%",
        display: "block",
        marginBottom: spaceBelow,
        objectFit: "contain",
        objectPosition: "left bottom",
        filter: isDark
          ? "brightness(0) invert(1) drop-shadow(0 4px 24px rgb(0 0 0 / 0.6))"
          : "drop-shadow(0 4px 24px rgb(0 0 0 / 0.6))",
      }}
    />
  );
}
