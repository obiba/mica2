import { defineBoot } from '#q-app';
import { createI18n } from 'vue-i18n';
import { messages as formMessages } from '@obiba/quasar-ui-json-form';
import appMessages from 'src/i18n';
import { Quasar, Cookies, Lang } from 'quasar';
import type { Ref } from 'vue';

type Messages = Record<string, unknown>;

function isObject(value: unknown): value is Messages {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** deep merge, `override` wins key by key, namespaces are merged */
export function deepMerge(base: Messages, override: Messages): Messages {
  const result: Messages = { ...base };
  Object.entries(override).forEach(([key, value]) => {
    const current = result[key];
    result[key] = isObject(value) && isObject(current) ? deepMerge(current, value) : value;
  });
  return result;
}

// the renderer messages of quasar-json-form (error.*, localized.*, files.*...) under the app's
export const messages = {
  en: deepMerge(formMessages.en as Messages, appMessages.en),
  fr: deepMerge(formMessages.fr as Messages, appMessages.fr),
} as typeof appMessages;

export type MessageLanguages = keyof typeof messages;
// Type-define 'en-US' as the master schema for the resource
export type MessageSchema = (typeof messages)['en'];

// See https://vue-i18n.intlify.dev/guide/advanced/typescript.html#global-resource-schema-type-definition
/* eslint-disable @typescript-eslint/no-empty-object-type */
declare module 'vue-i18n' {
  // define the locale messages schema
  export interface DefineLocaleMessage extends MessageSchema {}

  // define the datetime format schema
  export interface DefineDateTimeFormat {}

  // define the number format schema
  export interface DefineNumberFormat {}
}
/* eslint-enable @typescript-eslint/no-empty-object-type */

const defaultLocales = ['en', 'fr'];

const locales = defaultLocales;

function getCurrentLocale(): string {
  let detectedLocale = Cookies.get('locale')
    ? Cookies.get('locale') // previously selected
    : Quasar.lang.getLocale(); // browser
  if (!detectedLocale) {
    detectedLocale = locales[0];
  } else if (!locales.includes(detectedLocale)) {
    detectedLocale = detectedLocale.split('-')[0];
    if (!detectedLocale || !locales.includes(detectedLocale)) {
      detectedLocale = locales[0];
    }
  }
  return detectedLocale || locales[0] || 'en';
}

const i18n = createI18n<{ message: MessageSchema }, MessageLanguages>({
  locale: getCurrentLocale(),
  fallbackLocale: locales[0] || 'en',
  globalInjection: true,
  legacy: false,
  // a copy: setLocaleMessage replaces the languages of this object, the built-in texts are kept apart
  messages: { ...messages },
});

/** the Quasar texts (table footer, dialog buttons, date picker) of each interface language */
const quasarLangs: Record<string, () => Promise<{ default: unknown }>> = {
  en: () => import('quasar/lang/en-US'),
  fr: () => import('quasar/lang/fr'),
};

export default defineBoot(({ app }) => {
  // Set i18n instance on app
  app.use(i18n);
  watch(
    i18n.global.locale as unknown as Ref<string>,
    async (locale) => {
      const pack = quasarLangs[locale] ?? quasarLangs.en;
      if (pack) Lang.set((await pack()).default as Parameters<typeof Lang.set>[0]);
    },
    { immediate: true },
  );
});

const t = i18n.global.t;

export { i18n, t, locales, getCurrentLocale };
