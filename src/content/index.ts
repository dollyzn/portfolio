import type { AppLocale } from "@/i18n/routing";
import { en } from "./en";
import { pt } from "./pt";
import type { LocaleContent } from "./types";

const catalog: Record<AppLocale, LocaleContent> = { pt, en };

export const getContent = (locale: AppLocale) => catalog[locale];
export type { Decision, Job, LocaleContent, Screen } from "./types";
