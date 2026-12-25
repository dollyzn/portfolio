"use client";

import Image from "next/image";
import { useFrame } from "@/aim/store";

/** A sala parada na última cena que a pessoa jogou. */
export function AimFrame({ sizes }: { sizes: string }) {
  const frame = useFrame();
  return <Image src={frame ?? "/mira.webp"} unoptimized={frame !== null} alt="" fill loading="eager" sizes={sizes} className="object-cover" />;
}
