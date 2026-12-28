"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/** Copia `text`, e o desenho vira um certo por um instante. */
export function CopyButton({ text, label, done, className }: { text: string; label: string; done: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const icon = "col-start-1 row-start-1 size-4 transition-[opacity,scale] duration-200";
  return (
    <>
      <button type="button" title={label} aria-label={label} onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})} className={cn("icon-button size-9 text-soft hover:text-ink", className)}>
        <Copy aria-hidden className={cn(icon, copied && "scale-50 opacity-0")} />
        <Check aria-hidden className={cn(icon, "text-ok", !copied && "scale-50 opacity-0")} />
      </button>
      <span role="status" className="sr-only">
        {copied && done}
      </span>
    </>
  );
}
