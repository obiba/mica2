import type { MaybeRefOrGetter } from 'vue';
import { toJsonForms } from '@obiba/quasar-ui-json-form';
import type { AsfDiagnostic } from '@obiba/quasar-ui-json-form';
import { notifyError } from 'src/utils/notify';
import { useFormsStore, type AsfForm } from 'src/stores/forms';

export interface EntityFormOptions {
  /** render every control read-only */
  readonly?: MaybeRefOrGetter<boolean>;
}

/**
 * The form configuration of a document type (`/config/{type}/form`), as a JSON Forms
 * `(schema, uischema)` pair for `QJsonForm`: the definition is converted from the angular-schema-form
 * dialect when it is one (an array), else it is a UI schema (edited by the form builder).
 * Fetched again when the locale changes (the `t()` tokens are resolved by the server).
 */
export function useEntityForm(formPath: MaybeRefOrGetter<string>, options: EntityFormOptions = {}) {
  const formsStore = useFormsStore();
  const { locale } = useI18n({ useScope: 'global' });

  const loading = ref(false);
  const schema = ref<Record<string, unknown>>();
  const uischema = ref<Record<string, unknown>>();
  /** the texts stored with the form: the messages it gives to its controls (`website.error.pattern`) */
  const translations = ref<NonNullable<AsfForm['translations']>>({});
  const diagnostics = ref<AsfDiagnostic[]>([]);
  const ready = computed(() => schema.value !== undefined && uischema.value !== undefined);

  /** the latest load, a response to an older one (previous locale...) is ignored */
  let current = 0;

  async function load() {
    const call = ++current;
    loading.value = true;
    try {
      const form = await formsStore.getForm(toValue(formPath), locale.value);
      if (call !== current) return;
      const result = toJsonForms(form.schema, form.definition, {
        readonly: toValue(options.readonly) === true,
        logger: (diagnostic: AsfDiagnostic) => {
          const log = diagnostic.level === 'warn' ? console.warn : console.info;
          log(`[${toValue(formPath)}] ${diagnostic.message}`, diagnostic.key ?? '', diagnostic.element ?? '');
        },
      });
      schema.value = result.schema;
      uischema.value = result.uischema;
      translations.value = form.translations ?? {};
      diagnostics.value = result.diagnostics;
    } catch (error) {
      if (call !== current) return;
      schema.value = undefined;
      uischema.value = undefined;
      translations.value = {};
      notifyError(error);
    } finally {
      if (call === current) loading.value = false;
    }
  }

  watch([() => toValue(formPath), locale, () => toValue(options.readonly)], load, { immediate: true });

  return { loading, ready, schema, uischema, translations, diagnostics, reload: load };
}
