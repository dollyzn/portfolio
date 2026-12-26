"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { X } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { GUN_IDS, grant } from "@/aim/progress";
import { fromGame, readNumber, toGame } from "@/aim/sens";
import { readProgress, updateProgress } from "@/aim/store";
import { Modal } from "@/components/ui/modal";
import { usePathname, useRouter } from "@/i18n/navigation";
import { findCommand, GO_TO, LISTED, nameOf } from "@/lib/console/commands";
import { canFlash, flag } from "@/lib/flag";
import { findLook, hasLook, LOOK_IDS, LOOK_SECRET, lookName } from "@/lib/look";
import { celebrate } from "@/lib/season";
import { useSeason } from "@/lib/use-season";
import { useThemeFade } from "@/lib/use-theme-fade";
import { cn } from "@/lib/utils";
import { RESUME_FILE, resumeHref } from "@/resume/file";

type Line = { id: number; text: string; typed?: boolean };

const DIALOG = "console";
const backquote = flag("nsantos:tecla-console");

export function ConsoleButton({ label, className }: { label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => (document.getElementById(DIALOG) as HTMLDialogElement | null)?.showModal()}
      aria-keyshortcuts="Control+K Meta+K"
      className={cn("min-h-11 min-w-11 text-right font-mono text-sm text-soft hover:text-ink", className)}
    >
      <span aria-hidden>&gt;_ </span>
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );
}

export function Console() {
  const t = useTranslations("console");
  const id = useId();
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const season = useSeason();
  const setTheme = useThemeFade();
  const keyEnabled = useSyncExternalStore(backquote.subscribe, backquote.read, () => true);
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const chord = event.key?.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const typing = event.target instanceof Element && event.target.closest("input:not(#console input), textarea, select, [contenteditable]");
      // Pela posição, não pelo caractere: é ' no teclado brasileiro e ` no americano.
      const single = keyEnabled && event.code === "Backquote" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !typing;
      if (!chord && !single) return;
      const box = dialog.current;
      if (!box || event.repeat) return;
      event.preventDefault();
      if (box.open) box.close();
      else if (!document.querySelector("dialog[open]")) {
        document.exitPointerLock?.();
        box.showModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyEnabled]);

  // Mostra a resposta desde o começo: a linha digitada sobe até o topo só se o resto não couber.
  useEffect(() => {
    const typed = log.current?.querySelectorAll<HTMLElement>("[data-typed]");
    log.current?.scrollTo({ top: typed?.length ? typed[typed.length - 1].offsetTop : 0 });
  }, [lines]);

  // O teclado do celular cobre a página sem avisar o CSS: o console se ajusta ao pedaço que sobrou à vista.
  useEffect(() => {
    const view = window.visualViewport;
    const box = dialog.current;
    if (!view || !box) return;
    const fit = () => {
      // Com zoom de pinça, a pessoa está olhando de perto: nada de mexer.
      if (view.scale > 1.01) return;
      box.style.setProperty("--room", `${view.height}px`);
      box.style.setProperty("--shift", `${view.offsetTop}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);

  const answer = (typed: string): string[] | null => {
    const command = findCommand(typed);
    if (!command) return [t("unknown", { input: typed })];
    const path = GO_TO[command];
    if (path) {
      dialog.current?.close();
      router.push(path);
      return [];
    }
    switch (command) {
      case "help": {
        const width = Math.max(...LISTED.map((name) => nameOf(name, locale).length)) + 3;
        return [...LISTED.map((name) => nameOf(name, locale).padEnd(width) + t(`help.${name}`)), t("secret"), t("shortcut")];
      }
      case "resume": {
        const link = Object.assign(document.createElement("a"), { href: resumeHref(locale), download: RESUME_FILE[locale] });
        link.click();
        return [t("resume")];
      }
      case "theme": {
        const wanted = typed.trim().split(/\s+/).slice(1).join(" ");
        if (!wanted) {
          setTheme("other");
          return [];
        }
        const plain = { claro: "light", light: "light", escuro: "dark", dark: "dark" } as const;
        const common = plain[wanted.toLowerCase() as keyof typeof plain];
        const look = findLook(wanted);
        if (!common && !look) return [t("look.unknown", { name: wanted, command: nameOf("looks", locale) })];
        if (look && !hasLook(readProgress(), look)) return [t("look.locked", { hint: t(`look.hint.${LOOK_SECRET[look]}`) })];
        setTheme(look ?? common);
        return [look ? t(`look.worn.${look}`) : t("look.back")];
      }
      case "looks": {
        const width = Math.max(...LOOK_IDS.map((id) => lookName(id, locale).length)) + 3;
        const found = readProgress();
        return [
          ...LOOK_IDS.map((id) => lookName(id, locale).padEnd(width) + (hasLook(found, id) ? t("look.open", { command: `${nameOf("theme", locale)} ${lookName(id, locale)}` }) : t(`look.hint.${LOOK_SECRET[id]}`))),
          t("look.leave", { command: nameOf("theme", locale) }),
        ];
      }
      case "flash":
      case "smoke":
        if (!canFlash()) return [t("flashOff")];
        void import("@/lib/grenade").then(({ throwGrenade }) => throwGrenade(command)).catch(() => {});
        return [t(command)];
      case "sens": {
        // Como no CS: sem número, mostra o atual.
        const value = readNumber(typed.trim().split(/\s+/)[1] ?? "");
        const next = value === null ? null : fromGame("cs2", value);
        if (next !== null) updateProgress((progress) => ({ ...progress, sensitivity: next, sensGame: "cs2" }));
        return [t(next === null ? "sensNow" : "sensSet", { value: format.number(toGame("cs2", readProgress().sensitivity), { maximumFractionDigits: 3 }) })];
      }
      case "language":
        dialog.current?.close();
        router.replace(pathname, { locale: locale === "pt" ? "en" : "pt" });
        return [];
      case "key":
        backquote.write(!keyEnabled);
        return [t(keyEnabled ? "keyOff" : "keyOn")];
      case "clear":
        return null;
      case "quit":
        dialog.current?.close();
        return [];
      case "giveSkin":
        updateProgress((progress) => grant(progress, { skins: ["terminal"] }).progress);
        return [t("giveSkin")];
      case "impulse":
        updateProgress((progress) => grant(progress, { guns: GUN_IDS }).progress);
        return [t(command)];
      case "gamemode":
        updateProgress((progress) => grant(progress, { worlds: ["blocos"] }).progress);
        return [t(command)];
      case "night":
      case "day":
        setTheme(command === "night" ? "dark" : "light");
        return [t(command)];
      case "konami":
        updateProgress((progress) => grant(progress, { skins: ["ouro"] }).progress);
        return [t(command)];
      case "christmas":
      case "newYear":
        return [t(celebrate(command === "christmas" ? "natal" : "ano-novo") ? command : "offSeason")];
      case "hesoyam":
        return [t(command), t("hesoyamHint")];
      case "bomb":
      case "pastel":
      case "pipo":
      case "rush":
      case "leviathan":
      case "tracker":
      case "android":
      case "ripley":
      case "give":
      case "cheats":
      case "noclip":
      case "god":
      case "sudo":
        return [t(command)];
      default:
        return [];
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = input.trim();
    if (!typed) return;
    const output = answer(typed);
    const entry = (text: string, isTyped = false): Line => ({ id: nextId.current++, text, typed: isTyped });
    setLines(output === null ? [] : [...lines, entry(typed, true), ...output.map((text) => entry(text))]);
    setHistory([...history, typed]);
    setAt(history.length + 1);
    setInput("");
  };

  const browse = (event: ReactKeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.min(history.length, Math.max(0, at + step));
    setAt(next);
    setInput(history[next] ?? "");
  };

  return (
    <Modal
      ref={dialog}
      id={DIALOG}
      labelledBy={`${id}-title`}
      className="console dark top-(--shift,0px) m-0 w-full max-w-none rounded-none border-0 border-b-2 border-accent bg-[#08090b] font-mono text-[0.9375rem] shadow-none"
    >
      <div className="flex h-[min(28rem,max(60dvh,18rem),calc(var(--room,100dvh)-2px))] flex-col gap-3 px-5 py-4 max-sm:gap-1.5 max-sm:py-2.5 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-[0.9375rem] font-normal tracking-normal text-soft">
            {t("title")}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} className="icon-button">
            <X aria-hidden className="size-4.5" />
            <span className="sr-only">{t("close")}</span>
          </button>
        </div>
        <div ref={log} role="log" tabIndex={0} aria-labelledby={`${id}-title`} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <p>{t("welcome")}</p>
          {season && <p className="text-accent">{t(`hint.${season}`)}</p>}
          {lines.map((line) => (
            <p key={line.id} data-typed={line.typed || undefined} className={cn("whitespace-pre-wrap break-words", line.typed && "text-quiet")}>
              {line.typed ? `> ${line.text}` : line.text}
            </p>
          ))}
        </div>
        <form onSubmit={submit} className="flex items-center gap-3">
          <label htmlFor={`${id}-input`} className="text-accent">
            <span aria-hidden>&gt;</span>
            <span className="sr-only">{t("prompt")}</span>
          </label>
          <input
            id={`${id}-input`}
            autoFocus
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={browse}
            // Com menos de 16 px, o iPhone dá zoom na página ao tocar.
            className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
          />
        </form>
      </div>
    </Modal>
  );
}
