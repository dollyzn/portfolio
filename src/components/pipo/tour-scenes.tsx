import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { Check, ChevronRight, Minus, Nfc, Plus } from "lucide-react";
import { batches, BEHIND, change, FLAVORS, NUMBER, stock, total, type Flavor, type Order } from "@/lib/pipo/tour";
import { cn } from "@/lib/utils";

/** O laranja do react-menu, um tom abaixo para o texto branco passar de 4,5:1. */
export const BRAND = "bg-[#ad5715] text-white";
const PHOTOS: Record<Flavor, string> = { carne: "/react-menu/pastel-carne.webp", queijo: "/react-menu/pastel-queijo.webp" };

export const useMoney = () => {
  const format = useFormatter();
  return (value: number) => format.number(value, { style: "currency", currency: "BRL" });
};

const Photo = ({ flavor, className }: { flavor: Flavor; className?: string }) => <Image src={PHOTOS[flavor]} alt="" width={96} height={96} className={cn("size-12 flex-none rounded-xl object-cover", className)} />;

/** A moldura do painel da loja. */
function Screen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="w-full overflow-hidden rounded-2xl border bg-raised">
      <p className={cn("flex items-center gap-1.5 px-4 py-2 text-sm font-medium", BRAND)}>
        JJ Pastéis
        <ChevronRight aria-hidden className="size-3.5" />
        {title}
      </p>
      <div className="p-3 sm:p-5">{children}</div>
    </div>
  );
}

export function PhoneScene({ order, onOrder }: { order: Order; onOrder(next: Order): void }) {
  const t = useTranslations("demos.tour");
  const money = useMoney();
  return (
    <div className="mx-auto w-full max-w-80 rounded-[2.25rem] border-[6px] border-ink/85 bg-raised p-3.5 dark:border-line">
      <div className="flex items-center justify-between whitespace-nowrap px-1 pb-3 max-[22rem]:px-0">
        <p className="font-medium">JJ Pastéis</p>
        <p className="flex items-center gap-1.5 text-sm text-ok">
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {t("open")}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-2">
        {FLAVORS.map((flavor) => {
          const name = t(`flavor.${flavor}`).toLowerCase();
          return (
            <li key={flavor} className="flex items-center gap-2.5 rounded-2xl border p-2 max-[22rem]:gap-1.5">
              <Photo flavor={flavor} className="max-[22rem]:hidden" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-medium">{t(`flavor.${flavor}`)}</span>
                <span className="text-sm text-soft">{money(total({ carne: 0, queijo: 0, [flavor]: 1 }))}</span>
              </span>
              {([-1, 1] as const).map((by) => {
                const next = change(order, flavor, by);
                const Icon = by === 1 ? Plus : Minus;
                return (
                  <button
                    key={by}
                    type="button"
                    aria-label={t(by === 1 ? "more" : "less", { flavor: name })}
                    aria-disabled={next === order}
                    onClick={() => onOrder(next)}
                    className={cn("grid size-9 flex-none place-items-center rounded-full aria-disabled:cursor-not-allowed aria-disabled:opacity-40", by === 1 ? [BRAND, "order-3"] : "order-1 border")}
                  >
                    <Icon aria-hidden className="size-4" />
                  </button>
                );
              })}
              <output className="order-2 w-4 text-center font-medium tabular-nums">{order[flavor]}</output>
            </li>
          );
        })}
      </ul>
      <p className={cn("mt-3 flex justify-between rounded-2xl px-4 py-2.5 font-medium", BRAND)}>
        {t("total")}
        <span key={total(order)} className="pop-in tabular-nums">
          {money(total(order))}
        </span>
      </p>
    </div>
  );
}

export function CounterScene({ order, pay }: { order: Order; pay: "due" | "paying" | "paid" }) {
  const t = useTranslations("demos.tour");
  const money = useMoney();
  const value = money(total(order));
  return (
    <div className="grid w-full items-center gap-3 sm:grid-cols-[minmax(0,1fr)_5rem_auto] sm:gap-0">
      <Screen title={t("charge")}>
        <p className="text-sm text-soft">{t("order", { number: NUMBER })}</p>
        <p className="text-3xl font-medium tracking-tight tabular-nums">{value}</p>
        <p className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-[0.9375rem]">
          {t("card")}
          {pay === "paid" && (
            <span className="pop-in flex items-center gap-1 font-medium text-ok">
              <Check aria-hidden className="size-4" />
              {t("status.paid")}
            </span>
          )}
        </p>
      </Screen>
      {/* O valor indo para a maquininha, e a resposta voltando. */}
      <span aria-hidden className="relative h-0.5 bg-[repeating-linear-gradient(to_right,var(--quiet)_0_6px,transparent_6px_12px)] max-sm:hidden">
        <span className={cn("absolute -top-1.5 size-3.5 rounded-full transition-all duration-700 ease-in-out", pay === "due" ? "left-0 bg-[#c2661f] opacity-0" : pay === "paying" ? "left-full -translate-x-full bg-[#c2661f]" : "left-0 bg-ok")} />
      </span>
      <div className="mx-auto w-full max-w-44 rounded-[1.5rem] border border-white/15 bg-[#1f2125] p-3 text-white shadow-lg sm:w-44">
        <div className={cn("grid h-20 place-items-center rounded-xl p-2 text-center transition-colors duration-300 sm:h-32", pay === "paid" ? "bg-[#0c6e4f]" : "bg-[#34373d]")}>
          <div key={pay} className="pop-in">
            {pay === "due" ? (
              <p className="text-sm text-white/75">{t("ready")}</p>
            ) : (
              <>
                {pay === "paid" ? <Check aria-hidden className="mx-auto size-6" /> : <Nfc aria-hidden className="mx-auto size-6" />}
                <p className="mt-1 font-medium tabular-nums">{value}</p>
                <p className="text-sm">{t(pay === "paid" ? "approved" : "tap")}</p>
              </>
            )}
          </div>
        </div>
        <div aria-hidden className="mt-2.5 grid grid-cols-3 gap-1.5">
          {Array.from({ length: 9 }, (_, at) => (
            <span key={at} className={cn("h-3 rounded bg-white/15 sm:h-4", at > 5 && "max-sm:hidden")} />
          ))}
        </div>
      </div>
    </div>
  );
}

const lines = (order: Order) => FLAVORS.filter((flavor) => order[flavor] > 0);

export function QueueScene({ order }: { order: Order }) {
  const t = useTranslations("demos.tour");
  const columns: { id: "queued" | "making" | "done"; cards: { number: number; order: Order }[] }[] = [
    { id: "queued", cards: [{ number: NUMBER, order }, { number: NUMBER + 1, order: BEHIND }] },
    { id: "making", cards: [{ number: NUMBER - 1, order: { carne: 0, queijo: 2 } }] },
    { id: "done", cards: [{ number: NUMBER - 2, order: { carne: 1, queijo: 0 } }] },
  ];
  return (
    <Screen title={t("board.title")}>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {columns.map(({ id, cards }) => (
          <div key={id} className="min-w-0">
            <h3 className="truncate text-xs font-medium text-soft sm:text-sm">{t(`board.${id}`)}</h3>
            <ul className="mt-2 grid gap-2">
              {cards.map(({ number, order: one }) => {
                const mine = number === NUMBER;
                return (
                  <li key={number} className={cn("rounded-xl border p-2 sm:p-3", mine && "pop-in border-[#c2661f] shadow-[inset_0_0_0_1px_#c2661f]", id === "done" && "border-ok")} style={mine ? { transitionDelay: "500ms" } : undefined}>
                    <p className="flex flex-wrap items-baseline gap-x-1.5 text-lg font-medium leading-tight">
                      #{number}
                      {mine && <span className="text-xs text-soft">{t("mine")}</span>}
                    </p>
                    {lines(one).map((flavor) => (
                      <p key={flavor} className="truncate text-xs text-soft sm:text-sm">
                        {one[flavor]}× {t(`flavor.${flavor}`)}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function KitchenScene({ order }: { order: Order }) {
  const t = useTranslations("demos.tour");
  return (
    <Screen title={t("stop.kitchen")}>
      <ol className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
        {batches(order).map((batch, at) => {
          const flavor = batch.name as Flavor;
          return (
            <li key={batch.key} className={cn("rounded-xl border p-2.5 sm:p-4", at === 0 && "border-[#c2661f] shadow-[inset_0_0_0_1px_#c2661f]")}>
              <p className="text-sm text-soft">{t(at === 0 ? "now" : "next")}</p>
              <div className="mt-1 flex items-center gap-3">
                <p className="mr-auto leading-tight">
                  <span className="text-3xl font-medium tracking-tight tabular-nums sm:text-4xl">{batch.quantity}×</span> <span className="text-lg">{t(`flavor.${flavor}`)}</span>
                </p>
                <Photo flavor={flavor} />
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {batch.units.map((unit, index) => (
                  <li key={unit.orderId} className="pop-in rounded-full bg-surface px-2.5 py-0.5 text-sm tabular-nums" style={{ transitionDelay: `${400 + (at * 2 + index) * 220}ms` }}>
                    #{unit.orderNumber} · {unit.quantity}×
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </Screen>
  );
}

export function StockScene({ order, restocked }: { order: Order; restocked: boolean }) {
  const t = useTranslations("demos.tour");
  const format = useFormatter();
  const left = stock(order);
  const amount = { queijo: restocked ? 5000 : left.queijo.after, carne: left.carne.after };
  const full = { queijo: 5000, carne: left.carne.before };
  return (
    <Screen title={t("inventory")}>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <ul className="grid gap-4">
          {(["queijo", "carne"] as const).map((flavor) => (
            <li key={flavor}>
              <p className="flex justify-between gap-3">
                <span className="font-medium">{t(`flavor.${flavor}`)}</span>
                <span key={amount[flavor]} className={cn("pop-in tabular-nums", amount[flavor] ? "text-soft" : "font-medium text-danger")}>
                  {amount[flavor] ? t("left", { amount: format.number(amount[flavor]) }) : t("out")}
                </span>
              </p>
              <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-surface">
                <span
                  className={cn("block h-full origin-left rounded-full bg-[#c2661f] transition-transform duration-1000 ease-out-expo", !restocked && "starting:scale-x-(--from)")}
                  style={{ "--from": left[flavor].before / full[flavor], transform: `scaleX(${amount[flavor] / full[flavor]})` } as React.CSSProperties}
                />
              </span>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-3 rounded-xl border p-2.5 sm:self-start">
          <Photo flavor="queijo" className={cn("transition duration-500", !restocked && "opacity-55 grayscale")} />
          <p className="min-w-0 text-[0.9375rem] leading-tight">
            <span className="block text-sm text-soft">{t("menu")}</span>
            <span key={String(restocked)} className={cn("pop-in block font-medium", restocked ? "text-ok" : "text-danger")}>
              {t(restocked ? "on" : "off")}
            </span>
          </p>
        </div>
      </div>
    </Screen>
  );
}
