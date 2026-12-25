import { join } from "node:path";

/** Geist em TTF: o PDF do currículo e as imagens de compartilhamento não leem a fonte da web. */
export const fontPath = (weight: "Regular" | "Medium") => join(process.cwd(), "src/fonts", `Geist-${weight}.ttf`);
