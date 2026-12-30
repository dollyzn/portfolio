"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { FIELDS, money, type App, type Field, type Spot, type State } from "@/lib/robot/robot";
import { cn } from "@/lib/utils";
import { RobotHand } from "./robot-hand";

const APPS: App[] = ["portal", "paper", "erp"];
const two = (value: number) => String(value).padStart(2, "0");
export const clockOf = (seconds: number) => `08:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;

/** O que o robô vê e onde ele mexe. É a mesma história contada na fila, no diário e no aviso, então aqui nada é lido em voz alta. */
export function RobotDesk({ state, still }: { state: State; still: boolean }) {
  const t = useTranslations("demos.robot.screen");
  const desk = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLSpanElement>(null);
  const { bill, front } = state;

  const place = () => {
    const target = state.hand && desk.current!.querySelector(`[data-spot="${state.hand}"]`);
    const table = desk.current!.getBoundingClientRect();
    // A tela pode estar crescendo do cartão: a medida é a de dentro.
    const zoom = table.width / desk.current!.offsetWidth || 1;
    const box = target?.getBoundingClientRect();
    const x = box ? box.left - table.left + Math.min(box.width * 0.6, box.width - 16) - 6 : table.width * 0.72;
    const y = box ? box.top - table.top + box.height * 0.55 : table.height * 0.6;
    hand.current!.style.transform = `translate(${x / zoom}px, ${y / zoom}px)`;
  };
  useLayoutEffect(place, [state.hand]);
  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });

  const frame = (app: App) => ({ "data-front": front === app || undefined, "data-closed": state.opened.includes(app) ? undefined : true });
  const box = (spot: Spot, value = "") => (
    <span className="robot-box" data-spot={spot} data-typing={state.typing === spot || undefined}>
      {value}
    </span>
  );
  const action = (spot: Spot, label: string, className?: string) => (
    <span className={cn("robot-action", className)} data-spot={spot} data-pressed={state.pressed === spot || undefined}>
      {label}
    </span>
  );
  const written = (field: Field) => (field === "amount" ? money(bill!.amount) : bill![field]);

  return (
    <div ref={desk} aria-hidden data-robot={state.status} className="robot-desk h-[27.5rem] rounded-3xl sm:h-[30rem]">
      <div {...frame("portal")} className="robot-window robot-portal">
        <div className="flex h-9 flex-none items-center gap-1.5 bg-[#e9eaee] px-3 *:flex-none">
          {[0, 1, 2].map((dot) => (
            <i key={dot} className="size-2 rounded-full bg-[#b6b9c2]" />
          ))}
          <span className="ml-1.5 min-w-0 flex-1! truncate rounded-full bg-white px-3 py-0.5 font-mono text-xs text-[#555a66]">portal.exemplo/{t(state.view === "login" ? "loginPath" : "billsPath")}</span>
        </div>
        <div className="relative flex-1">
          <View on={state.view === "login"} className="grid content-center justify-items-center">
            <div className="w-full max-w-[17rem]">
              <Brand>{t("portal")}</Brand>
              <Label text={t("user")}>{box("user", state.user)}</Label>
              <Label text={t("pass")}>{box("pass", state.pass)}</Label>
              {action("enter", t("enter"), "mt-1 block!")}
            </div>
          </View>
          <View on={state.view === "list"}>
            <Brand>{bill?.name}</Brand>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[0.625rem] border border-[#dcdfe6] p-4">
              <p>
                <span className="block text-base font-semibold">{t("bill")}</span>
                <span className="text-[0.8125rem] text-[#565b66]">{t("dueOn", { date: bill?.due ?? "" })}</span>
              </p>
              {action("download", t("download"))}
            </div>
            <div className={cn("mt-4 h-[5px] overflow-hidden rounded-full bg-[#e4e7ec]", state.download === null && "opacity-0")}>
              <b className="block h-full bg-(--portal)" style={{ width: `${(state.download ?? 0) * 100}%` }} />
            </div>
          </View>
          <View on={state.view === "down"} className="grid content-center justify-items-center gap-1.5 text-center text-[#3b3f49]">
            <p className="text-[2.75rem] font-semibold leading-none tracking-tighter">503</p>
            <p className="max-w-64">{t("down")}</p>
          </View>
        </div>
      </div>

      <div {...frame("paper")} className="robot-window robot-paper">
        <div className="mb-3 flex items-baseline justify-between gap-2.5 border-b-2 border-[#15161a] pb-2 text-[0.96875rem] font-semibold">
          {bill?.name}
          <span className="whitespace-nowrap text-xs font-normal text-[#5d626d]">{t("file")}</span>
        </div>
        <dl className="grid gap-2">
          {(["cnpj", "number", "due", "amount"] as const).map((field) => (
            <div key={field}>
              <dt className="text-xs text-[#5d626d]">{t(`paper.${field}`)}</dt>
              <dd className="text-[0.9375rem] font-medium">
                <span
                  className={cn(
                    "-ml-1.5 rounded px-1.5 transition-colors duration-300",
                    state.read.includes(field) && (field === "amount" && state.differs ? "bg-[#ffc0b0]" : "bg-[#ffe27a]"),
                  )}
                >
                  {bill && written(field)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 grid gap-1.5 *:h-1.5 *:rounded-full *:bg-[#e7e9ee]">
          <i />
          <i className="w-[82%]" />
          <i className="w-[58%]" />
        </div>
      </div>

      <div {...frame("erp")} className="robot-window robot-erp">
        <header>
          {t("erp")}
          <i>×</i>
        </header>
        <div className="flex gap-4 overflow-hidden whitespace-nowrap border-b border-[#a9a69e] px-2 py-1">
          {(["file", "records", "tax", "help"] as const).map((item) => (
            <span key={item}>{t(`menu.${item}`)}</span>
          ))}
        </div>
        <div className="grid flex-1 grid-cols-2 content-start gap-x-3.5 gap-y-2 px-3 pt-3 sm:gap-y-2.5">
          {FIELDS.map((field) => (
            <div key={field} className={cn("min-w-0", field === "name" && "col-span-2")}>
              {t(`form.${field}`)}
              {box(field, state.form[field])}
            </div>
          ))}
          {action("save", t("save"), "justify-self-start")}
        </div>
        <p className="robot-foot" data-good={["saved", "found"].includes(state.foot) || undefined}>
          {t(`foot.${state.foot}`, { number: bill?.number ?? "" })}
        </p>
      </div>

      <div
        className={cn(
          "absolute left-1/2 top-[42%] z-8 w-[min(18rem,84%)] -translate-1/2 rounded-[0.625rem] bg-white p-4.5 shadow-[0_20px_50px_rgb(0_0_0/0.5)] transition-opacity duration-200",
          !state.popup && "opacity-0",
        )}
      >
        <p className="font-semibold">{t("popup.title")}</p>
        <p className="mb-3.5 mt-1 text-[#565b66]">{t("popup.body")}</p>
        <div className="flex justify-end gap-2">
          <span className="robot-action bg-[#2458c5]!">{t("popup.now")}</span>
          {action("later", t("popup.later"), "bg-[#eceef2]! text-[#15161a]!")}
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-12 flex h-11 items-center gap-1 bg-(--bar) px-2.5 text-[0.8125rem] text-ink sm:gap-1.5">
        {APPS.map((app) => (
          <span key={app} className={cn("whitespace-nowrap rounded-lg px-2 py-1 transition-colors duration-200 sm:px-3", front === app && "bg-(--bar-now)")}>
            {t(`app.${app}`)}
          </span>
        ))}
        <span className="ml-auto font-mono tabular-nums">{clockOf(state.clock)}</span>
      </div>

      <RobotHand ref={hand} label={t("robot")} style={still ? { transition: "none" } : undefined} />

      <div className={cn("absolute inset-0 z-20 grid place-content-center bg-[#050506] text-center font-mono text-[0.9375rem] text-[#d8d8d4] transition-[opacity,visibility] duration-150", state.power === "on" && "invisible opacity-0")}>
        {state.power === "starting" && t("power.starting")}
        {state.power === "resuming" && t("power.resuming", { step: String(bill?.step ?? 0) })}
      </div>
    </div>
  );
}

function View({ on, className, children }: { on: boolean; className?: string; children: ReactNode }) {
  return <div className={cn("absolute inset-0 px-5.5 py-4.5 transition-[opacity,visibility] duration-250", className, !on && "invisible opacity-0")}>{children}</div>;
}

function Brand({ children }: { children: ReactNode }) {
  return (
    <p className="mb-4 flex items-center gap-2 text-base font-semibold text-[#0b5d4a]">
      <span className="grid size-5.5 place-items-center rounded-md bg-(--portal) text-white">
        <Zap className="size-3.5 fill-current" />
      </span>
      {children}
    </p>
  );
}

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="mb-3 text-[0.78125rem] text-[#565b66]">
      {text}
      <div className="mt-0.5 text-sm text-[#15161a]">{children}</div>
    </div>
  );
}
