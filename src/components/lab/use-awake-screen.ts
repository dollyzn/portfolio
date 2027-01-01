import { useEffect } from "react";

/** Enquanto `on`, o celular não apaga a tela sozinho. Onde não dá, nada muda. */
export function useAwakeScreen(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const hold = () => {
      if (document.hidden) return;
      navigator.wakeLock.request("screen").then(
        (held) => (gone ? void held.release() : (lock = held)),
        () => {},
      );
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [on]);
}
