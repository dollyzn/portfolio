import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import { Expand } from "@/components/home/expand";
import { Slats } from "@/components/home/slats";
import { BandFace } from "@/components/lab/band-face";
import { PREVIEWS } from "@/components/lab/previews";
import { Link } from "@/i18n/navigation";

const { fold: Fold, body: Body, liquid: Liquid, booth: Booth } = PREVIEWS;

/** O Lab visto por uma persiana: cinco experimentos em pé, e um deles sempre aberto. O desenho vem pronto do servidor. */
export async function LabCard({ style }: { style: CSSProperties }) {
  const t = await getTranslations("home");
  return (
    <article data-morph="lab" className="card group bento-strip rise isolate h-44 sm:h-auto" style={style}>
      <Slats>
        <Liquid />
        <Fold />
        <Body />
        <span data-face>
          <BandFace player="drums" />
        </span>
        <Booth />
      </Slats>
      <Expand />
      <h2 className="m-3.5 text-sm tracking-normal">
        {/* Adiantar o Lab traria o CSS dele para quem só passou o cursor. */}
        <Link href="/lab" prefetch={false} className="card-link inline-block">
          <span className="relative block rounded-full bg-raised px-3.5 py-2">{t("lab.title")}</span>
        </Link>
      </h2>
      <p className="sr-only">{t("lab.body")}</p>
    </article>
  );
}
