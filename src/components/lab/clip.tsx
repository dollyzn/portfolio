import { useCallback } from "react";
import { Download, X } from "lucide-react";
import { keep } from "@/lab/keep";

/** O vídeo que acabou de ser feito no aparelho: ver, guardar ou jogar fora. */
export function Clip({ blob, file, title, note, keepIt, drop, onClose }: { blob: Blob; file: string; title: string; note: string; keepIt: string; drop: string; onClose(): void }) {
  // O endereço do vídeo nasce e morre com o painel.
  const show = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return;
      const url = URL.createObjectURL(blob);
      video.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );
  return (
    <section aria-label={title} className="lab-clip">
      <video ref={show} autoPlay loop muted playsInline aria-label={title} className="max-h-[34vh] w-full rounded-2xl object-contain" />
      <p className="mt-2.5 text-[0.9375rem] text-soft">{note}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" autoFocus onClick={() => void keep(blob, `${file}.${blob.type.includes("mp4") ? "mp4" : "webm"}`)} className="button button-primary min-h-11 px-4.5">
          <Download aria-hidden className="size-4.5" />
          {keepIt}
        </button>
        <button type="button" onClick={onClose} className="button min-h-11 px-4.5 hover:bg-surface">
          <X aria-hidden className="size-4.5" />
          {drop}
        </button>
      </div>
    </section>
  );
}
