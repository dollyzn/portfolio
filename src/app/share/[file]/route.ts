import { notFound } from "next/navigation";
import { SHARES } from "@/share/file";
import { renderShare } from "@/share/render";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => SHARES.map(({ file }) => ({ file }));

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const share = SHARES.find((one) => one.file === file);
  if (!share) notFound();
  return renderShare(share.locale, share.path);
}
