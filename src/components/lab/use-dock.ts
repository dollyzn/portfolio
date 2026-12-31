import { useEffect, useEffectEvent, type RefObject } from "react";

/** Avisa quanto do pé do palco os botões cobrem, de 0 a 1, agora e a cada mudança de tamanho. */
export function useDock(host: RefObject<HTMLElement | null>, change: (part: number) => boolean | void) {
  const tell = useEffectEvent(change);
  useEffect(() => {
    const dock = document.querySelector(".lab-dock");
    const node = host.current;
    if (!node) return;
    const measure = () => {
      const [box, low] = [node.getBoundingClientRect(), dock?.getBoundingClientRect()];
      return !!low && !!box.height && tell(Math.min(0.6, Math.max(0, (box.bottom - low.top) / box.height))) !== false;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    if (dock) observer.observe(dock);
    // O desenho nasce depois de a tela abrir.
    const later = setInterval(() => measure() && clearInterval(later), 60);
    return () => {
      observer.disconnect();
      clearInterval(later);
    };
  }, [host]);
}
