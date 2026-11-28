/**
 * i18n settings. To add a language:
 *   1. add its code to `locales`
 *   2. copy messages/en.json to messages/<code>.json and translate it
 * English is the default and the fallback for missing locales.
 */
export const locales = ["en"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

/** Cookie that holds a user's chosen locale. */
export const localeCookie = "NEXT_LOCALE";

export function isLocale(value: string | undefined): value is Locale {
  return locales.includes(value as Locale);
}
