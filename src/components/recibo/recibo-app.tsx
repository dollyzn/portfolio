"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "@wrksz/themes/client";
import { whenSettled } from "@/lib/morph";
import { cn } from "@/lib/utils";

/**
 * O app de verdade. Só carrega depois que a tela terminou de abrir. Ele avisa
 * quando acorda, e a partir daí o tema dele segue o do site.
 */
export function ReciboApp({ src, title, loading }: { src: string; title: string; loading: string }) {
  const { resolvedTheme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<"closed" | "loading" | "ready">("closed");
  const [listening, setListening] = useState(false);
  const { origin } = new URL(src);

  useEffect(() => {
    let gone = false;
    void whenSettled().then(() => {
      if (!gone) setState("loading");
    });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === origin && event.source === frame.current?.contentWindow && event.data?.type === "recibo-livre:pronto") setListening(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin]);

  useEffect(() => {
    if (listening) frame.current?.contentWindow?.postMessage({ type: "recibo-livre:tema", tema: resolvedTheme === "dark" ? "dark" : "light" }, origin);
  }, [listening, resolvedTheme, origin]);

  return (
    <div className="relative h-[min(54rem,82dvh)] overflow-hidden rounded-2xl border bg-page">
      <p className="absolute inset-0 grid place-items-center text-[0.9375rem] text-soft">{loading}</p>
      {state !== "closed" && (
        <iframe ref={frame} src={src} title={title} onLoad={() => setState("ready")} className={cn("absolute inset-0 size-full rounded-[inherit] bg-page transition-opacity duration-400", state === "loading" && "opacity-0")} />
      )}
    </div>
  );
}
