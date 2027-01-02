"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight, LoaderCircle, ScanLine, Volume2, VolumeX } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Behind } from "@/components/lab/behind";
import { SENSE_ICONS } from "@/components/lab/sense-icons";
import { TourGuide, TourNext, useVisiting, type Visit } from "@/components/lab/tour";
import type { Sense } from "@/components/lab/use-sense";
import { useXray } from "@/components/lab/xray";
import { Link } from "@/i18n/navigation";
import type { AppPath } from "@/i18n/routing";
import type { ExperimentId, SenseId } from "@/lab/experiments";
import { TROUBLES, type Trouble } from "@/lab/senses/sense";
import { soundFlag } from "@/lab/audio/speaker";
import { xray } from "@/lab/xray";
import { cn } from "@/lib/utils";

/** O canto de cima à direita: som, raio X, como foi feito e próximo experimento. */
export function StageTools({ id, next, sound, plate, visit }: { id: ExperimentId; next: { href: AppPath; title: string }; /** O lugar deste na visita guiada, se ele faz parte dela. */ visit?: Visit; sound?: boolean; /** Este experimento tem raio X. */ plate?: boolean }) {
  const t = useTranslations("lab");
  const on = useSyncExternalStore(soundFlag.subscribe, soundFlag.read, () => true);
  const seeing = useXray();
  const touring = useVisiting() && !!visit;
  useEffect(() => () => xray.write(false), [id]);
  return (
    <>
    {touring && <TourGuide {...visit} />}
    <div data-lab-tools className="absolute right-2 top-2 z-3 flex items-center sm:right-4 sm:top-4">
      {sound && (
        <button type="button" onClick={() => soundFlag.write(!on)} className="icon-button hover:bg-ink/10">
          {on ? <Volume2 aria-hidden className="size-5" /> : <VolumeX aria-hidden className="size-5" />}
          <span className="sr-only">{on ? t("mute") : t("unmute")}</span>
        </button>
      )}
      {plate && (
        <button type="button" aria-pressed={seeing} onClick={() => xray.write(!seeing)} title={t("xray")} className="icon-button hover:bg-ink/10 aria-pressed:bg-ink aria-pressed:text-raised">
          <ScanLine aria-hidden className="size-5" />
          <span className="sr-only">{t("xray")}</span>
        </button>
      )}
      <Behind id={id} />
      {touring ? (
        <TourNext next={visit.next} />
      ) : (
        <Link href={next.href} className="flex min-h-11 items-center gap-2 rounded-full px-3 text-[0.9375rem] transition-colors hover:bg-ink/10">
          <span className="max-sm:sr-only">{t("next", { title: next.title })}</span>
          <ArrowRight aria-hidden className="size-4.5" />
        </Link>
      )}
    </div>
    </>
  );
}

const isTrouble = (state: string): state is Trouble => (TROUBLES as readonly string[]).includes(state);

/**
 * O pedido de permissão: diz para que serve e o que acontece com os dados antes
 * de o navegador perguntar. Recusar, ou não ter o sensor, nunca impede de usar.
 */
export function SenseCard<T>({ id, sense, why, privacy, without, folded, next }: { id: Exclude<SenseId, "none">; sense: Sense<T>; why: string; /** O que acontece com a imagem, o som ou a posição. */ privacy: string; /** O que fazer sem o sensor. */ without: string; /** Já está em uso sem o sensor: o pedido encolhe para não cobrir. */ folded?: boolean; /** É o próximo passo: abre mesmo em tela estreita. */ next?: boolean }) {
  const t = useTranslations("lab");
  const format = useFormatter();
  // Em tela estreita, ou com o celular deitado, o pedido começa recolhido: aberto, ele cobriria o experimento.
  const [wide] = useState(() => matchMedia("(width >= 48rem) and (height >= 30rem)").matches);
  const [asked, setOpen] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const open = asked ?? (next || (wide && !folded && !busy));
  // Quem já está mexendo na cena não precisa do pedido por cima dela.
  useEffect(() => {
    const use = ({ target }: Event) => (target as Element).closest?.(".lab-stage") && setBusy(true);
    addEventListener("pointerup", use);
    return () => removeEventListener("pointerup", use);
  }, []);
  const Icon = SENSE_ICONS[id];
  const { state, part } = sense;
  const trouble = isTrouble(state) ? state : null;
  const waiting = state === "asking" || state === "loading";

  if (state === "on" || (!open && !waiting && !trouble && state !== "away"))
    return (
      <button type="button" onClick={state === "on" ? sense.stop : () => setOpen(true)} className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet">
        <Icon aria-hidden className={cn("size-4.5", state === "on" && "text-accent")} />
        {t(state === "on" ? `senses.${id}.stop` : `senses.${id}.use`)}
      </button>
    );

  return (
    <section aria-label={t(`senses.${id}.name`)} className="w-[23rem] max-w-full rounded-3xl border border-line bg-raised p-4.5 text-[0.9375rem] leading-snug">
      <div role="status">
        {trouble ? (
          <>
            <p className="font-medium">{t(`senses.${id}.trouble`, { why: trouble })}</p>
            <p className="mt-1 text-soft">{without}</p>
          </>
        ) : state === "away" ? (
          <p className="font-medium">{t(`senses.${id}.away`)}</p>
        ) : state === "loading" ? (
          <p className="flex items-center gap-2 font-medium">
            <LoaderCircle aria-hidden className="size-4.5 motion-safe:animate-spin" />
            {t(part < 1 ? "loadingModel" : "warming")}
          </p>
        ) : state === "asking" ? (
          <p className="font-medium">{t("asking")}</p>
        ) : (
          <>
            <p className="font-medium">{why}</p>
            <p className="mt-1 text-soft">{privacy}</p>
          </>
        )}
      </div>
      {state === "loading" && (
        <div className="mt-3 flex items-center gap-3">
          <div role="progressbar" aria-label={t("loadingModel")} aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
            <div className="h-full origin-left bg-accent" style={{ transform: `scaleX(${part})` }} />
          </div>
          <span className="w-10 text-right text-sm tabular-nums text-soft">{format.number(part, { style: "percent" })}</span>
        </div>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {waiting ? (
          <button type="button" onClick={sense.stop} className="button button-quiet min-h-11 px-4.5">
            {t("cancel")}
          </button>
        ) : (
          <>
            <button type="button" onClick={sense.start} className={cn("button min-h-11 px-4.5", trouble ? "button-quiet" : "button-primary")}>
              <Icon aria-hidden className="size-4.5" />
              {trouble || state === "away" ? t("retry") : t(`senses.${id}.start`)}
            </button>
            <button
              type="button"
              onClick={() => {
                sense.stop();
                setOpen(false);
              }}
              className="button min-h-11 px-4.5 hover:bg-surface"
            >
              {trouble || state === "away" ? t("dismiss") : t(`senses.${id}.skip`)}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
