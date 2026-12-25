"use client";

import { useEffect, useState } from "react";
import { whenSettled } from "@/lib/morph";
import { cn } from "@/lib/utils";

/** O app de verdade. Só carrega depois que a tela terminou de abrir, por cima da imagem dele. */
export function ReciboApp({ src, title }: { src: string; title: string }) {
  const [state, setState] = useState<"closed" | "loading" | "ready">("closed");
  useEffect(() => {
    let gone = false;
    void whenSettled().then(() => {
      if (!gone) setState("loading");
    });
    return () => {
      gone = true;
    };
  }, []);
  if (state === "closed") return null;
  return (
    <iframe
      src={src}
      title={title}
      onLoad={() => setState("ready")}
      className={cn("absolute inset-0 size-full bg-page transition-opacity duration-400", state === "loading" && "opacity-0")}
    />
  );
}
