import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createLink, type Link, type LinkView } from "@/lab/link/link";
import { isRoom } from "@/lab/link/protocol";

const INVITE = "sala";
const OFF: LinkView = { state: "off", why: null, room: null, code: null, path: null, want: "auto", first: false };

/** O convite fica depois do #: essa parte do endereço não chega ao servidor do site nem aos registros dele. */
export const inviteOf = (room: string) => `${location.origin}${location.pathname}#${INVITE}=${room}`;
const invited = () => {
  const room = new URLSearchParams(location.hash.slice(1)).get(INVITE);
  return isRoom(room) ? room : null;
};

export type Pair<M> = { view: LinkView; /** A sala do convite que abriu esta página. */ invite: string | null; open(): void; join(to: { room: string } | { code: string }): void; leave(): void; read(): Link<M> | null };

/** A ligação com outro aparelho, que se desfaz ao sair da página. */
export function useLink<M>({ toy, read, onHear, onMeet, onPart }: { toy: string; read(value: unknown): M | null; onHear(message: M): void; onMeet?(first: boolean): void; onPart?(): void }): Pair<M> {
  const link = useRef<Link<M> | null>(null);
  const [view, setView] = useState(OFF);
  const [invite, setInvite] = useState(invited);
  const parse = useEffectEvent(read);
  const hear = useEffectEvent(onHear);
  const meet = useEffectEvent((first: boolean) => onMeet?.(first));
  const part = useEffectEvent(() => onPart?.());
  useEffect(() => {
    const made = createLink<M>({ toy, read: (value) => parse(value), onHear: (message) => hear(message), onMeet: (first) => meet(first), onPart: () => part(), onChange: setView });
    link.current = made;
    const leave = () => made.leave();
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      link.current = null;
      made.stop();
    };
  }, [toy]);

  // Com os dois ligados, a tela não apaga no meio.
  const on = view.state === "on";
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

  return {
    view,
    invite,
    open: () => link.current?.open(),
    join: (to) => link.current?.join(to),
    leave() {
      link.current?.leave();
      setInvite(null);
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
    },
    read: () => link.current,
  };
}
