<template>
  <q-json-form
    :model-value="modelValue"
    :schema="schema"
    :uischema="uischema"
    :readonly="readonly"
    :languages="systemStore.languages"
    :validation-mode="validationMode"
    @update:model-value="emit('update:modelValue', $event)"
    @update:errors="errors = $event"
  />
</template>

<script setup lang="ts">
import type { ErrorObject } from 'ajv';
import type { ValidationMode } from '@jsonforms/core';
import { QJsonForm } from '@obiba/quasar-ui-json-form';
import type { FormModel } from 'src/composables/useDocumentModel';

interface Props {
  modelValue: FormModel;
  readonly?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{ 'update:modelValue': [model: FormModel] }>();
const { t } = useI18n();
const systemStore = useSystemStore();

const field = (key: string) => t(`persons.field.${key}`);
const text = (key: string) => ({ title: field(key), type: 'string' });
const localized = (key: string) => ({ title: field(key), type: 'object', format: 'localizedString' });
/** suggested titles; any other typed title is kept, existing persons hold many other values */
const TITLES = ['Dr.', 'Prof.'];
/**
 * `onInputValue` is passed on to the QSelect: the title is saved as it is typed (Quasar text
 * autocomplete pattern). Not `editable`: its new-value mode keeps a typed title on Enter or Tab
 * only, dropped on blur, and its Enter empties the input, which would erase the title here.
 */
const controlOptions: Record<string, object> = {
  title: { values: TITLES, onInputValue: setTitle },
};

function setTitle(value: string) {
  const title = value === '' ? undefined : value;
  if (props.modelValue.title !== title) emit('update:modelValue', { ...props.modelValue, title });
}
const control = (path: string) => ({
  type: 'Control',
  scope: `#/properties/${path.split('.').join('/properties/')}`,
  options: { dense: true, ...controlOptions[path] },
});
const column = (title: string, paths: string[]) => ({
  type: 'VerticalLayout',
  options: { class: 'col-12 col-md-6' },
  elements: [
    { type: 'Label', text: t(`persons.${title}`), options: { class: 'text-h6 q-mb-md' } },
    ...paths.map(control),
  ],
});

const schema = computed(() => ({
  type: 'object',
  properties: {
    title: { ...text('title'), format: 'typeahead' },
    firstName: text('first_name'),
    lastName: text('last_name'),
    academicLevel: text('academic_level'),
    email: { ...text('email'), pattern: '^\\S+@\\S+$' },
    phone: text('phone'),
    institution: {
      type: 'object',
      properties: {
        name: localized('institution_name'),
        department: localized('department'),
        address: {
          type: 'object',
          properties: {
            street: localized('street'),
            city: localized('city'),
            zip: text('zip'),
            state: text('state'),
            country: { ...text('country'), format: 'obibaCountriesUiSelect' },
          },
        },
      },
    },
  },
  required: ['lastName'],
}));

const uischema = computed(() => ({
  type: 'VerticalLayout',
  options: { class: 'row q-col-gutter-md' },
  elements: [
    column('identification', ['title', 'firstName', 'lastName', 'academicLevel', 'email', 'phone']),
    column('institution', [
      'institution.name',
      'institution.department',
      'institution.address.street',
      'institution.address.city',
      'institution.address.zip',
      'institution.address.state',
      'institution.address.country',
    ]),
  ],
}));

// errors are shown after the first explicit validation only, as in the documents forms
const validationMode = ref<ValidationMode>('ValidateAndHide');
const errors = ref<ErrorObject[]>([]);

/** shows the errors and tells whether the form is valid */
function validate(): boolean {
  validationMode.value = 'ValidateAndShow';
  return errors.value.length === 0;
}

defineExpose({ validate });
</script>
