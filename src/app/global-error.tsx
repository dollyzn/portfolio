"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isMissingFile, renew } from "@/lib/renew";

/*
 * O último recurso: caiu até o layout. Nada aqui depende do resto do site, nem
 * dos textos nem dos estilos, porque eles podem ser justamente o que faltou.
 */
const TEXT = {
  pt: { title: "Esta página não carregou", body: "Algo quebrou por aqui. Recarregar costuma resolver.", missing: "O site foi atualizado com esta aba aberta. Recarregar costuma resolver.", reload: "Recarregar", home: "Voltar para o início" },
  en: { title: "This page didn't load", body: "Something broke on this side. Reloading usually fixes it.", missing: "The site was updated while this tab was open. Reloading usually fixes it.", reload: "Reload", home: "Back to home" },
};

const DARK = "color-scheme:dark;--page:#0e0e10;--ink:#f2f2ef;--soft:#b4b4ae;--quiet:#96968f;--line:#2b2b2f;--accent:#7db0ff";
const CSS = `
:root{color-scheme:light;--page:#f3f3f1;--ink:#141416;--soft:#5a5a55;--quiet:#75756f;--line:#dcdcd7;--accent:#1a5bd0}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${DARK}}}
:root[data-theme=dark]{${DARK}}
body{margin:0;min-height:100dvh;box-sizing:border-box;padding:clamp(1.5rem,5vw,4rem);display:flex;flex-direction:column;align-items:flex-start;justify-content:safe flex-end;background:var(--page);color:var(--ink);font:1.125rem/1.5 ui-sans-serif,system-ui,sans-serif}
strong{font-weight:500;font-size:clamp(7rem,24vw,17rem);line-height:.85;letter-spacing:-.06em;margin-bottom:3.5rem}
@media (height<34rem){strong{display:none}}
small{margin-left:.1em;font-size:.32em;color:var(--quiet)}
h1{margin:0;font-weight:500;font-size:clamp(2.125rem,4vw,3.5rem);line-height:1.14;letter-spacing:-.045em;text-wrap:balance}
p{margin:.75rem 0 2rem;color:var(--soft)}
div{display:flex;flex-wrap:wrap;gap:.75rem}
button,a{box-sizing:border-box;min-height:2.875rem;padding:.5rem 1.375rem;display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:999px;background:none;color:inherit;font:inherit;font-weight:500;text-decoration:none;cursor:pointer}
button{background:var(--ink);border-color:var(--ink);color:var(--page)}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}`;

const never = () => () => {};
const isEnglish = () => /^\/en(\/|$)/.test(location.pathname);
/** O tema que a pessoa escolheu, onde o `ThemeProvider` guarda. */
function savedTheme() {
  try {
    const theme = localStorage.getItem("theme");
    return theme === "dark" || theme === "light" ? theme : undefined;
  } catch {
    return undefined;
  }
}

export default function GlobalError({ error }: { error: unknown }) {
  const english = useSyncExternalStore(never, isEnglish, () => false);
  const theme = useSyncExternalStore(never, savedTheme, () => undefined);
  const text = TEXT[english ? "en" : "pt"];

  useEffect(() => void renew(error), [error]);

  return (
    <html lang={english ? "en" : "pt-BR"} data-theme={theme}>
      <head>
        <title>{text.title}</title>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <strong aria-hidden>
          0<small>/30</small>
        </strong>
        <h1>{text.title}</h1>
        <p>{isMissingFile(error) ? text.missing : text.body}</p>
        <div>
          <button type="button" onClick={() => location.reload()}>
            {text.reload}
          </button>
          {/* Endereço de verdade: a navegação do Next pode ser o que quebrou. */}
          <a href={english ? "/en" : "/"}>{text.home}</a>
        </div>
      </body>
    </html>
  );
}
