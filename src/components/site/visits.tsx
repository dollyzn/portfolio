"use client";

import { useEffect } from "react";

/** O código do Cloudflare Web Analytics. Ele é público: vai junto com a página. */
const TOKEN = "8e9eb52572fa4cffa3e671c01ffb85d3";

/** Conta as visitas, sem cookies. Só no endereço de verdade: em testes e na minha máquina, nada sai daqui. */
export function Visits() {
  useEffect(() => {
    // Um convite de sala ou um bilhete viaja depois do #. O contador apaga essa parte, mas aqui nem carrega.
    if (/^#(sala|bilhete)=/.test(location.hash)) return;
    if (location.hostname !== "nsantos.dev" || document.querySelector("script[data-cf-beacon]")) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.dataset.cfBeacon = JSON.stringify({ token: TOKEN });
    document.body.append(script);
  }, []);
  return null;
}
