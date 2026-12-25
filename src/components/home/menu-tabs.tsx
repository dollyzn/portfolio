"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { PipoCard } from "@/components/pipo/pipo-card";
import { CounterScene, KitchenScene, PhoneScene, QueueScene } from "@/components/pipo/tour-scenes";
import { FIRST } from "@/lib/pipo/tour";
import { cn } from "@/lib/utils";

const TABS = ["pipo", "menu", "counter", "queue", "kitchen"] as const;
const LAST = TABS.length - 1;
const CARD = { due: 700, paying: 1500 };

/**
 * O cartão do react-menu na home: o Pipo e, nas outras abas, as cenas do
 * passeio. O pedido montado no cardápio é o mesmo que aparece nas seguintes.
 */
export function MenuTabs({ label }: { label: string }) {
  const id = useId();
  const t = useTranslations("home");
  const [selected, setSelected] = useState(0);
  const [order, setOrder] = useState(FIRST);
  const [pay, setPay] = useState<"due" | "paying" | "paid">("due");
  const now = TABS[selected];

  // No balcão a cobrança anda sozinha, uma vez por visita.
  useEffect(() => {
    if (now !== "counter" || pay === "paid") return;
    const timer = setTimeout(() => setPay(pay === "due" ? "paying" : "paid"), CARD[pay]);
    return () => clearTimeout(timer);
  }, [now, pay]);

  const open = (at: number) => {
    setSelected(at);
    setPay("due");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowRight: selected === LAST ? 0 : selected + 1, ArrowLeft: selected === 0 ? LAST : selected - 1, Home: 0, End: LAST }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    open(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative z-2 -ml-3 flex max-sm:-mr-5 max-sm:overflow-x-auto max-sm:pr-5 max-sm:[scrollbar-width:none] sm:gap-1">
        {TABS.map((tab, at) => (
          <button
            key={tab}
            id={`${id}-tab-${at}`}
            type="button"
            role="tab"
            aria-selected={at === selected}
            aria-controls={`${id}-panel-${at}`}
            tabIndex={at === selected ? 0 : -1}
            onClick={() => open(at)}
            className={cn("min-h-11 flex-none rounded-full px-3 text-sm font-medium max-[22rem]:px-2 sm:px-3.5", at === selected ? "bg-surface" : "text-soft hover:bg-surface/60")}
          >
            {t(`reactMenu.tab.${tab}`)}
          </button>
        ))}
      </div>
      {TABS.map((tab, at) => (
        <div
          key={tab}
          id={`${id}-panel-${at}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${at}`}
          tabIndex={0}
          hidden={at !== selected}
          className={cn(
            "min-h-0 flex-1 overflow-hidden rounded-t-xl border border-b-0 bg-surface transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5",
            // Fica por cima do link do cartão, mas só os botões recebem o toque: no resto, o cartão abre.
            tab === "menu" && "pointer-events-none relative z-2 [&_button]:pointer-events-auto",
          )}
        >
          {tab === "pipo" ? (
            <PipoCard />
          ) : (
            at === selected && (
              <div className={cn("pop-in px-3 pt-3 sm:px-6", tab !== "menu" && "sm:pt-5")}>
                {/* Um pouco menor, para o total também caber. */}
                {tab === "menu" && (
                  <div className="[zoom:0.82]">
                    <PhoneScene order={order} onOrder={setOrder} />
                  </div>
                )}
                {tab === "counter" && <CounterScene order={order} pay={pay} />}
                {tab === "queue" && <QueueScene order={order} />}
                {tab === "kitchen" && <KitchenScene order={order} />}
              </div>
            )
          )}
        </div>
      ))}
    </div>
  );
}
