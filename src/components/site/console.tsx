"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@wrksz/themes/client";
import { GUN_IDS, grant } from "@/aim/progress";
import { updateProgress } from "@/aim/store";
import { Modal } from "@/components/ui/modal";
import { usePathname, useRouter } from "@/i18n/navigation";
import { findCommand, GO_TO, LISTED, nameOf } from "@/lib/console/commands";
import { flag } from "@/lib/flag";
import { celebrate } from "@/lib/season";
import { useSeason } from "@/lib/use-season";
import { cn } from "@/lib/utils";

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
  const router = useRouter();
  const pathname = usePathname();
  const season = useSeason();
  const { resolvedTheme, setTheme } = useTheme();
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

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines]);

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
      case "theme":
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
        return [];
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
      case "bomb":
      case "pastel":
      case "pipo":
      case "rush":
      case "hesoyam":
      case "leviathan":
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
      className="console dark m-0 w-full max-w-none rounded-none border-0 border-b-2 border-accent bg-[#08090b] font-mono text-[0.9375rem] shadow-none"
    >
      <div className="flex h-[min(28rem,60dvh)] flex-col gap-3 px-5 py-4 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-[0.9375rem] font-normal tracking-normal text-soft">
            {t("title")}
          </h2>
          <button type="button" onClick={() => dialog.current?.close()} className="icon-button">
            <X aria-hidden className="size-4.5" />
            <span className="sr-only">{t("close")}</span>
          </button>
        </div>
        <div ref={log} role="log" tabIndex={0} aria-labelledby={`${id}-title`} className="min-h-0 flex-1 overflow-y-auto">
          <p>{t("welcome")}</p>
          {season && <p className="text-accent">{t(`hint.${season}`)}</p>}
          {lines.map((line) => (
            <p key={line.id} className={cn("whitespace-pre-wrap break-words", line.typed && "text-quiet")}>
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
            className="h-11 min-w-0 flex-1 bg-transparent outline-none"
          />
        </form>
      </div>
    </Modal>
  );
}
