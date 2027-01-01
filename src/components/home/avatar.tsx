"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";
import { mountBurn } from "@/lib/burn";

/**
 * O avatar do GitHub e, por baixo dele, o rosto. Passar o mouse no nome (`data-me`) põe fogo.
 * Com a página "Sobre mim" aberta ele fica no rosto: na volta, a foto encolhe até virar o
 * avatar, e só então o fogo traz o desenho.
 */
export function Avatar() {
  const root = useRef<HTMLSpanElement>(null);
  const avatar = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const burn = useRef<ReturnType<typeof mountBurn>>(null);
  const open = usePathname() === "/sobre";
  const held = useRef(open);

  useEffect(() => {
    const name = root.current?.closest<HTMLElement>("[data-me]");
    if (!name || !avatar.current || !canvas.current) return;
    const fire = mountBurn(canvas.current, avatar.current);
    burn.current = fire;
    const listen = new AbortController();
    const show = () => fire.to(1);
    const hide = () => held.current || fire.to(0);
    // No toque não há como passar por cima: tocar já abre a página, com a foto grande.
    // `pointermove`, e não `pointerenter`: em conexão lenta o mouse pode ter chegado antes deste código.
    name.addEventListener("pointermove", (event) => event.pointerType !== "touch" && show(), listen);
    name.addEventListener("pointerleave", (event) => event.pointerType !== "touch" && hide(), listen);
    // Só para quem chegou com o Tab. Ao fechar uma tela o foco também volta para cá, e aí não é para queimar.
    name.addEventListener("keyup", (event) => event.key === "Tab" && show(), listen);
    name.addEventListener("focusout", () => !name.matches(":hover") && hide(), listen);
    return () => {
      listen.abort();
      fire.stop();
    };
  }, []);

  useEffect(() => {
    held.current = open;
    if (open) burn.current?.to(1, true);
    else if (!root.current?.closest("[data-me]")?.matches(":hover")) burn.current?.to(0);
  }, [open]);

  return (
    <span ref={root} className="relative block size-[1.12em]">
      <span data-morph="photo" className="relative block size-full overflow-hidden rounded-full">
        <Image src="/nata.webp" alt="" width={84} height={105} className="absolute inset-0 size-full origin-[42%_52%] scale-125 object-cover object-[50%_40%]" />
        <Image ref={avatar} src="/avatar.webp" alt="" width={72} height={72} preload className="relative size-full object-cover" />
      </span>
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute -inset-[60%] size-[220%] max-w-none" />
    </span>
  );
}
