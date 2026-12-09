<template>
  <!-- same markup as a json form field (title above, dense input, error space below): its row lines up with Title -->
  <div class="q-input-field">
    <div class="q-form-title">{{ t('persons.find_institution') }}</div>
    <q-select
      :model-value="null"
      :options="options"
      :placeholder="t('persons.find_institution_hint')"
      :error="false"
      use-input
      input-debounce="300"
      dense
      @filter="onFilter"
      @update:model-value="onSelect"
    >
      <template v-slot:prepend>
        <q-icon name="search" />
      </template>
      <template v-slot:no-option>
        <q-item>
          <q-item-section class="text-grey">{{ t('persons.no_institution') }}</q-item-section>
        </q-item>
      </template>
    </q-select>
  </div>
</template>

<script setup lang="ts">
/**
 * Json form element (`type: 'InstitutionSearch'`) listing the institutions already entered for other persons;
 * the person holding the chosen one is given to `uischema.options.onSelect`.
 */
import type { PersonDto } from 'src/models/Mica';
import { usePersonsStore } from 'src/stores/persons';
import { notifyError } from 'src/utils/notify';
import { institutionOptions, institutionQuery, type InstitutionOption } from 'src/utils/persons';

defineOptions({ inheritAttrs: false });

interface Props {
  uischema: { options?: { onSelect?: (person: PersonDto) => void } };
}

const props = defineProps<Props>();
const { t, locale } = useI18n();
const personsStore = usePersonsStore();

/** the persons read to find the institutions, the more the fewer institutions missed among the duplicates */
const LIMIT = 100;

const options = ref<InstitutionOption[]>([]);

function onFilter(text: string, update: (callback: () => void) => void, abort: () => void) {
  const query = institutionQuery(text, locale.value);
  if (!query) {
    update(() => {
      options.value = [];
    });
    return;
  }
  personsStore
    .search({ query, from: 0, limit: LIMIT, sort: 'lastName', order: 'asc' })
    .then((result) => {
      update(() => {
        // a degraded search lists all the persons, whatever the query
        options.value = result.degraded ? [] : institutionOptions(result.persons, locale.value);
      });
    })
    .catch((error) => {
      abort();
      notifyError(error);
    });
}

function onSelect(option: InstitutionOption | null) {
  if (option) props.uischema.options?.onSelect?.(option.person);
}
</script>
