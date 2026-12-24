import Image from "next/image";
import { cn } from "@/lib/utils";

const SHOTS = [
  { name: "landing", width: 960, height: 600, show: "max-sm:hidden" },
  { name: "landing-mobile", width: 728, height: 1520, show: "sm:hidden" },
];

/** A capa do app, na versão de celular ou de computador, conforme a tela de quem vê. */
export function ReciboShot({ sizes, className }: { sizes: string; className?: string }) {
  return SHOTS.flatMap(({ name, width, height, show }) =>
    (["light", "dark"] as const).map((theme) => (
      <Image
        key={name + theme}
        src={`/projects/recibo-livre/${name}-${theme}.webp`}
        alt=""
        width={width}
        height={height}
        sizes={sizes}
        className={cn("w-full object-cover", theme === "light" ? "theme-light" : "theme-dark", show, className)}
      />
    )),
  );
}
