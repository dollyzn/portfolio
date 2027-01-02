import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { INVITE } from "@/components/lab/use-link";
import { ALONE, createCrowd, type Crowd, type CrowdView } from "@/lab/link/crowd";
import { isRoom } from "@/lab/link/protocol";

const invited = () => {
  const room = new URLSearchParams(location.hash.slice(1)).get(INVITE);
  return isRoom(room) ? room : null;
};

export type Ring<M> = { view: CrowdView; /** A sala do convite que abriu esta página. */ invite: string | null; open(): void; join(to: { room: string } | { code: string }): void; leave(): void; read(): Crowd<M> | null };

/** Uma roda de vários aparelhos, que se desfaz ao sair da página. */
export function useCrowd<M>({ toy, read, onHear, onCome, onGo }: { toy: string; read(value: unknown): M | null; onHear(from: string, message: M): void; onCome?(life: string): void; onGo?(life: string): void }): Ring<M> {
  const crowd = useRef<Crowd<M> | null>(null);
  const [view, setView] = useState(ALONE);
  const [invite, setInvite] = useState(invited);
  const parse = useEffectEvent(read);
  const hear = useEffectEvent(onHear);
  const come = useEffectEvent((life: string) => onCome?.(life));
  const go = useEffectEvent((life: string) => onGo?.(life));
  useEffect(() => {
    const made = createCrowd<M>({ toy, read: (value) => parse(value), onHear: (from, message) => hear(from, message), onCome: (life) => come(life), onGo: (life) => go(life), onChange: setView });
    crowd.current = made;
    const leave = () => made.leave();
    addEventListener("pagehide", leave);
    return () => {
      removeEventListener("pagehide", leave);
      crowd.current = null;
      made.stop();
    };
  }, [toy]);
  useAwakeScreen(view.mates.length > 0);

  return {
    view,
    invite,
    open: () => crowd.current?.open(),
    join: (to) => crowd.current?.join(to),
    leave() {
      crowd.current?.leave();
      setInvite(null);
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
    },
    read: () => crowd.current,
  };
}
