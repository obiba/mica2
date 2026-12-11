<template>
  <div @click="onLinkClick">
    <q-spinner-dots v-if="loading && !converted" color="primary" size="2em" />
    <q-json-form
      v-if="converted"
      :model-value="modelValue"
      :schema="converted.schema"
      :uischema="converted.uischema"
      :readonly="readonly"
      :languages="languages"
      :translations="translations"
      :validation-mode="validationMode"
      :additional-errors="additionalErrors ?? []"
      @update:model-value="emit('update:modelValue', $event)"
      @update:errors="onErrors"
    />
  </div>
</template>

<script setup lang="ts">
import type { ErrorObject } from 'ajv';
import type { ValidationMode } from '@jsonforms/core';
import { QJsonForm } from '@obiba/quasar-ui-json-form';
import { useEntityForm } from 'src/composables/useEntityForm';
import type { FormModel } from 'src/composables/useDocumentModel';

interface Props {
  modelValue: FormModel;
  /** REST path of the form configuration: `/config/network/form` */
  formPath: string;
  readonly?: boolean;
  /** errors found apart from the schema ones (unique id...), shown on their controls */
  additionalErrors?: ErrorObject[];
}

const props = defineProps<Props>();
const emit = defineEmits<{
  'update:modelValue': [model: FormModel];
  'update:errors': [errors: ErrorObject[]];
}>();

const systemStore = useSystemStore();
const languages = computed(() => systemStore.languages);

const { loading, schema, uischema, translations } = useEntityForm(() => props.formPath, { readonly: () => props.readonly === true });
const converted = computed(() =>
  schema.value && uischema.value ? { schema: schema.value, uischema: uischema.value } : undefined,
);

// errors are shown after the first explicit validation only (as the legacy `schemaFormValidate`
// broadcast did): a new document must not open with every required field in red
const validationMode = ref<ValidationMode>('ValidateAndHide');
const errors = ref<ErrorObject[]>([]);

function onErrors(value: ErrorObject[]) {
  errors.value = value;
  emit('update:errors', value);
}

/**
 * the links of the form texts to other sites open in a new tab: followed in place, they would replace
 * the form and lose what is being filled in (the form renderer drops their `target` attribute)
 */
function onLinkClick(event: MouseEvent) {
  const root = event.currentTarget;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(link instanceof HTMLAnchorElement) || !(root instanceof Element) || !root.contains(link)) return;
  const url = new URL(link.href, window.location.href);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin === window.location.origin) return;
  event.preventDefault();
  window.open(url.href, '_blank', 'noopener');
}

/** shows the errors and tells whether the form is valid (schema and renderer-level checks) */
function validate(): boolean {
  validationMode.value = 'ValidateAndShow';
  return errors.value.length === 0;
}

defineExpose({ validate, errors });
</script>
