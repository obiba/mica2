import { createApp } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import type { ErrorObject } from 'ajv';
import { Quasar } from 'quasar';
import langEn from 'quasar/lang/en-US';
import langFr from 'quasar/lang/fr';
import JsonFormPlugin from '@obiba/quasar-ui-json-form';
import 'quasar/dist/quasar.css';
import '@quasar/extras/material-icons/material-icons.css';
import '@obiba/quasar-ui-json-form/dist/index.css';
import './styles.css';
import DataAccessForm from './DataAccessForm.vue';
import { createFormI18n, loadMicaTranslations } from './i18n';
import { createFileUploadHooks } from './files';
import type { FormMessages, MicaDataAccessFormApi, MountOptions } from './types';

/** class of the form root and of the Quasar portal nodes (menus, dialogs), see vite.forms.config.mjs */
const ROOT_CLASS = 'mica-json-form';

const QUASAR_LANGS: Record<string, any> = { en: langEn, fr: langFr };

type FormInstance = ComponentPublicInstance & { validate(): boolean; getModel(): Record<string, any>; getErrors(): ErrorObject[] };

let form: FormInstance | null = null;
let formSchema: Record<string, any> = {};
let messages: FormMessages | null = null;
let contextPath = '';
let contentHash: string | null | undefined;

function mount(selector: string, options: MountOptions): void {
  const el = document.querySelector(selector);
  if (!el) {
    console.error(`[data-access-form] mount element '${selector}' not found: the page template must contain it`);
    return;
  }
  el.classList.add(ROOT_CLASS);
  contextPath = options.contextPath || '';
  messages = options.messages;
  formSchema = options.schema;
  contentHash = options.contentHash;
  // a page restored from the back/forward cache holds a stale content hash
  window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });

  const i18n = createFormI18n(options.lang);
  const app = createApp(DataAccessForm, {
    schema: options.schema,
    definition: options.definition,
    modelValue: options.model,
    readOnly: options.readOnly,
    lang: options.lang,
    fileUpload: createFileUploadHooks(contextPath),
  });
  app.use(Quasar, {
    lang: QUASAR_LANGS[options.lang] || langEn,
    config: { globalNodes: { class: ROOT_CLASS } },
  });
  app.use(i18n);
  app.use(JsonFormPlugin);
  form = app.mount(el) as FormInstance;

  loadMicaTranslations(i18n, contextPath, options.lang).catch((error) => console.warn('[data-access-form]', error));
}

/**
 * The model with the text of the fields constrained by a pattern (emails...) trimmed: an address copied and pasted
 * often comes with a space, that the pattern accepts.
 */
export function trimPatterned(schema: Record<string, any> | undefined, value: any, root = schema): any {
  const schemas = branches(schema, root);
  if (typeof value === 'string') return schemas.some((s) => s.pattern) ? value.trim() : value;
  if (Array.isArray(value)) {
    return value.map((item) => trimPatterned({ allOf: schemas.map((s) => s.items).filter(Boolean) }, item, root));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) =>
      [key, trimPatterned({ allOf: schemas.map((s) => s.properties?.[key]).filter(Boolean) }, item, root)]));
  }
  return value;
}

/** the schema and every subschema that may apply to the same value: combinators, conditionals, dependencies, local $ref */
function branches(schema: any, root: any, seen = new Set<any>()): any[] {
  if (!schema || typeof schema !== 'object' || seen.has(schema)) return [];
  seen.add(schema);
  const subs = [
    ...(schema.allOf || []), ...(schema.anyOf || []), ...(schema.oneOf || []),
    schema.if, schema.then, schema.else,
    ...Object.values(schema.dependencies || {}).filter((d) => !Array.isArray(d)),
    ...Object.values(schema.dependentSchemas || {}),
    typeof schema.$ref === 'string' && schema.$ref.startsWith('#')
      ? schema.$ref.slice(1).split('/').filter(Boolean).reduce((node: any, key: string) => node?.[key.replace(/~1/g, '/').replace(/~0/g, '~')], root)
      : undefined,
  ];
  return [schema, ...subs.flatMap((sub) => branches(sub, root, seen))];
}

/** current validation errors (AJV-shaped), for support / debugging from the browser console */
function errors(): ErrorObject[] {
  return ensureMounted().getErrors();
}

function ensureMounted(): FormInstance {
  if (!form || !messages) {
    throw new Error('[data-access-form] mount() must be called first');
  }
  return form;
}

function validate(): boolean {
  const valid = ensureMounted().validate();
  if (valid) {
    MicaService.toastSuccess(messages!.validationSuccess);
  } else {
    // an invalid form can be saved with warning
    MicaService.toastWarning(messages!.validationError);
  }
  return valid;
}

function save(id: string, type?: string, aId?: string): void {
  const instance = ensureMounted();
  let url = `/ws/data-access-request/${id}/model`;
  let redirect = `/data-access-form/${id}`;
  if (type && aId) {
    url = `/ws/data-access-request/${id}/${type}/${aId}/model`;
    redirect = `/data-access-${type}-form/${aId}`;
  }
  axios
    .put(MicaService.normalizeUrl(url), trimPatterned(formSchema, instance.getModel()), {
      headers: { 'Content-Type': 'application/json' },
      params: contentHash == null ? undefined : { contentHash },
    })
    .then(() => MicaService.redirect(MicaService.normalizeUrl(redirect)))
    .catch((error: any) => {
      // the typed values stay on screen unless the user chooses to reload
      if (error?.response?.status === 409) {
        if (window.confirm(messages!.conflictOnSave)) window.location.reload();
        else contentHash = null; // the user keeps their values: the next save replaces the other changes
        return;
      }
      MicaService.toastError(messages!.errorOnSave);
      console.dir(error);
    });
}

function submit(id: string, type?: string, aId?: string): void {
  if (ensureMounted().validate()) {
    DataAccessService.submit(id, type, aId);
  } else {
    // an invalid form cannot be submitted
    MicaService.toastError(messages!.validationErrorOnSubmit);
  }
}

function approveAgreement(id: string, aId: string): void {
  if (ensureMounted().validate()) {
    DataAccessService.approve(id, 'agreement', aId);
  } else {
    MicaService.toastError(messages!.validationErrorOnSubmit);
  }
}

const api: MicaDataAccessFormApi = { mount, validate, save, submit, approveAgreement, errors };
window.MicaDataAccessForm = api;

export default api;
