import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { whenSettled } from "@/lib/morph";

type Engine = { stop(): void };

/** Monta o desenho de um experimento quando a tela termina de abrir, e desmonta ao sair. */
export function useEngine<T extends Engine>(host: RefObject<HTMLElement | null>, mount: (host: HTMLElement) => T | Promise<T>) {
  const engine = useRef<T | null>(null);
  const [failed, setFailed] = useState(false);
  const build = useEffectEvent(mount);
  useEffect(() => {
    let gone = false;
    void (async () => {
      await whenSettled();
      if (gone || !host.current) return;
      try {
        const built = await build(host.current);
        if (gone) return built.stop();
        engine.current = built;
      } catch (error) {
        console.info(error);
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      engine.current?.stop();
      engine.current = null;
    };
  }, [host]);
  return { engine, failed };
}
