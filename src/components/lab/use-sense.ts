import { useEffect, useEffectEvent, useRef, useState } from "react";
import { troubleOf, type Opening, type Sensor, type Trouble } from "@/lab/senses/sense";

export type SenseState = "off" | "asking" | "loading" | "on" | "away" | Trouble;
export type Sense<T> = {
  state: SenseState;
  /** Quanto do modelo já desceu, de 0 a 1. */
  part: number;
  start(): void;
  stop(): void;
  /** O sensor ligado, para ler a cada quadro. */
  read(): T | null;
};

/** Liga um sensor só quando pedem e desliga ao sair, ao trocar de aba ou ao dar erro. */
export function useSense<T extends Sensor>(open: (opening: Opening) => Promise<T>, { onStart, onStop }: { onStart?: (sensor: T) => void; onStop?: () => void } = {}): Sense<T> {
  const [state, setState] = useState<SenseState>("off");
  const [part, setPart] = useState(0);
  const sensor = useRef<T | null>(null);
  const turn = useRef<AbortController | null>(null);

  const drop = () => {
    turn.current?.abort();
    turn.current = null;
    sensor.current?.stop();
    if (sensor.current) onStop?.();
    sensor.current = null;
  };
  const end = (next: SenseState) => {
    drop();
    setState(next);
  };

  const start = async () => {
    drop();
    const mine = new AbortController();
    turn.current = mine;
    setPart(0);
    setState("asking");
    const live = () => turn.current === mine;
    try {
      const opened = await open({
        signal: mine.signal,
        progress: (value) => {
          if (!live()) return;
          setState("loading");
          setPart(value);
        },
        lost: () => live() && end("failed"),
      });
      if (!live()) return opened.stop();
      sensor.current = opened;
      onStart?.(opened);
      setState("on");
    } catch (error) {
      if (live()) end(troubleOf(error));
    }
  };

  const onHide = useEffectEvent(() => {
    if (document.hidden && sensor.current) end("away");
  });
  const onLeave = useEffectEvent(drop);
  useEffect(() => {
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      onLeave();
    };
  }, []);

  return { state, part, start: () => void start(), stop: () => end("off"), read: () => sensor.current };
}
