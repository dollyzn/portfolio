"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * A home fica montada atrás da tela aberta, para o cartão ter para onde voltar.
 * Quem entra direto por outra página recebe só ela no HTML; a home vem depois.
 */
export function HomeLayer({ children }: { children: ReactNode }) {
  const open = usePathname() !== "/";
  const [ready, setReady] = useState(!open);
  useEffect(() => {
    const later = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(later);
  }, []);
  if (open && !ready) return null;
  return (
    <div className="overflow-clip" inert={open}>
      <div data-home={open ? "behind" : "front"}>{children}</div>
    </div>
  );
}
