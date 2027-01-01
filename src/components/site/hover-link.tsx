"use client";

import { useState, type ComponentProps } from "react";
import { Link } from "@/i18n/navigation";

/** Só baixa a outra página quando a pessoa mostra que vai: passa o cursor, encosta o dedo ou chega pelo teclado. */
export function HoverLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [near, setNear] = useState(false);
  const come = () => setNear(true);
  return <Link {...props} prefetch={near ? null : false} onPointerEnter={come} onPointerDown={come} onFocus={come} />;
}
