"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { emptyApi, sendOrder } from "@/lib/network/flaky-api";

export function NetworkDemo() {
  const t = useTranslations("demos.network");
  const id = useId();
  const [api, setApi] = useState(emptyApi);
  const [badSignal, setBadSignal] = useState(true);
  const [useKey, setUseKey] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [response, setResponse] = useState<number | null>(null);

  const send = () => {
    const result = sendOrder(api, { key: useKey ? "pedido-1" : null, dropResponse: badSignal });
    setApi(result.state);
    setResponse(result.response);
    setAttempts(attempts + 1);
  };
  const reset = () => {
    setApi(emptyApi);
    setResponse(null);
    setAttempts(0);
  };

  const count = api.orders.length;
  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Check id={`${id}-signal`} checked={badSignal} onChange={setBadSignal} label={t("signal")} />
        <Check
          id={`${id}-key`}
          checked={useKey}
          onChange={(next) => {
            setUseKey(next);
            reset();
          }}
          label={t("key")}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-raised p-5">
          <h3 className="text-lg">{t("customer")}</h3>
          <p role="status" className="mt-2 min-h-13 text-lg">
            {attempts === 0 ? t("waiting") : response === null ? t("lost") : t("confirmed", { order: response })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={send} className="button button-primary">
              {attempts === 0 ? t("send") : t("retry")}
            </button>
            {attempts > 0 && (
              <button type="button" onClick={reset} className="button button-quiet">
                {t("reset")}
              </button>
            )}
          </div>
        </div>
        <div className="rounded-xl bg-raised p-5">
          <h3 className="text-lg">{t("server")}</h3>
          <p role="status" className="mt-2 font-semibold">
            {t("saved", { count })}
            {count > 1 && <span className="block text-danger">{t("duplicated", { count })}</span>}
            {count === 1 && useKey && attempts > 1 && <span className="block text-ok">{t("safe")}</span>}
          </p>
          <ol className="mt-3 text-[0.95rem] text-soft">
            {api.log.slice(-6).map((entry) => (
              <li key={entry.id} className="pop-in border-t py-1.5">
                {t(`log.${entry.kind}`, { order: entry.order })}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function Check({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-5 accent-accent" />
      {label}
    </label>
  );
}
