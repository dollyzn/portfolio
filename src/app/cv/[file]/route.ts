import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { RESUME_FILE } from "@/resume/file";
import { renderResume } from "@/resume/render";

/** O PDF nasce no build, dos mesmos textos das páginas: mudou o site, mudou o currículo. */
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => routing.locales.map((locale) => ({ file: RESUME_FILE[locale] }));

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const locale = routing.locales.find((id) => RESUME_FILE[id] === file);
  if (!locale) notFound();
  return new Response(new Uint8Array(await renderResume(locale)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${file}"` },
  });
}
