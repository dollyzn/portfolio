"use client";

import { useLayoutEffect } from "react";
import { LOOK_SCRIPT, restoreLook } from "@/lib/look";

/** Põe o tema escondido: pelo script, antes da primeira pintura; pelo efeito, quando a troca de idioma refaz o `<html>`. */
export function LookScript() {
  useLayoutEffect(restoreLook, []);
  return (
    <script
      // No navegador o script não rodaria de novo, e o React avisa no console; como texto, ele fica quieto.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }}
    />
  );
}
