import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { motionFlag } from "@/lib/flag";

const QUERY = "(prefers-reduced-motion: reduce)";

export const useReducedMotion = () =>
  useSyncExternalStore(
    (listener) => {
      const query = matchMedia(QUERY);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => matchMedia(QUERY).matches,
    () => false,
  );

/** À vista, e com as animações ligadas no site e no sistema. */
export function useAwake(ref: RefObject<HTMLElement | null>) {
  const [seen, setSeen] = useState(false);
  const on = useSyncExternalStore(motionFlag.subscribe, motionFlag.read, () => true);
  const reduced = useReducedMotion();
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [ref]);
  return seen && on && !reduced;
}
