<template>
  <q-dialog v-model="show">
    <q-card class="dialog-md">
      <q-card-section>
        <div class="text-h6">{{ t(kind === 'collected' ? 'study.publish_datasets' : 'study.publish_protocols') }}</div>
        <div class="text-hint">
          {{ t(kind === 'collected' ? 'study.publish_datasets_hint' : 'study.publish_protocols_hint') }}
        </div>
      </q-card-section>
      <q-separator />
      <q-card-section>
        <q-table
          v-model:selected="selected"
          flat
          dense
          :rows="rows"
          :columns="columns"
          row-key="id"
          selection="multiple"
          :loading="loading"
          :pagination="{ rowsPerPage: 0 }"
          hide-pagination
          :no-data-label="t('study.no_publishable_datasets')"
        >
          <template #header-selection>
            <q-checkbox
              :model-value="allSelected"
              dense
              :disable="selectable.length === 0"
              @update:model-value="onToggleAll"
            />
          </template>
          <template #body-selection="scope">
            <q-checkbox v-model="scope.selected" dense :disable="scope.row.hint !== undefined" />
          </template>
          <template #body-cell-status="scope">
            <q-td :props="scope">
              <document-status-badge :state="scope.row.dataset.state" show-status />
            </q-td>
          </template>
          <template #body-cell-action="scope">
            <q-td :props="scope">
              {{ t(`study.dataset_action.${scope.row.action}`) }}
              <q-icon v-if="scope.row.hint" name="info" color="grey-7" class="q-ml-xs">
                <q-tooltip>{{ t(scope.row.hint) }}</q-tooltip>
              </q-icon>
              <q-chip v-if="scope.row.requireIndexing" dense square color="warning" text-color="white" class="q-ml-sm">
                {{ t('study.dataset_require_indexing') }}
              </q-chip>
            </q-td>
          </template>
        </q-table>
      </q-card-section>
      <q-separator />
      <q-card-actions align="right" class="bg-grey-3">
        <q-btn flat :label="t('cancel')" color="secondary" v-close-popup />
        <q-btn
          :label="`${t('apply')} (${selected.length})`"
          color="primary"
          :disable="disable || selected.length === 0"
          v-close-popup
          @click="onApply"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import type { QTableColumn } from 'quasar';
import type { DatasetDto } from 'src/models/Mica';
import DocumentStatusBadge from 'src/components/documents/DocumentStatusBadge.vue';
import {
  studyDatasetAction,
  type StudyDatasetAction,
  type StudyDatasetsKind,
} from 'src/composables/useStudyDatasets';
import { localized } from 'src/utils/persons';

interface Props {
  kind: StudyDatasetsKind;
  /** the datasets of the study that the user can publish */
  datasets: DatasetDto[];
  loading?: boolean;
  /** the ids of the datasets selected when the dialog opens */
  selection?: string[];
  /** the selection cannot be applied yet */
  disable?: boolean;
  /** the user can index datasets again (a reviewer of some datasets only cannot) */
  canIndex?: boolean;
}

interface Row {
  id: string;
  acronymLabel: string;
  nameLabel: string;
  action: StudyDatasetAction;
  requireIndexing: boolean;
  /** why applying does nothing to the dataset (an i18n key): the row cannot be selected */
  hint: string | undefined;
  dataset: DatasetDto;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  selection: () => [],
  disable: false,
  canIndex: true,
});
const show = defineModel<boolean>({ required: true });
const emit = defineEmits<{ apply: [datasets: DatasetDto[]] }>();
const { t, locale } = useI18n();

const columns = computed<QTableColumn[]>(() => [
  { name: 'acronym', label: t('acronym'), field: 'acronymLabel', align: 'left', sortable: true },
  { name: 'name', label: t('name'), field: 'nameLabel', align: 'left', sortable: true, style: 'white-space: normal' },
  { name: 'status', label: t('status'), field: 'id', align: 'left' },
  { name: 'action', label: t('study.dataset_action.title'), field: 'action', align: 'left' },
]);

function rowHint(action: StudyDatasetAction): string | undefined {
  if (action === 'skip') return 'study.dataset_action.skip_hint';
  if (action === 'index' && !props.canIndex) return 'study.dataset_action.index_hint';
  return undefined;
}

const rows = computed<Row[]>(() =>
  props.datasets
    .map((dataset) => {
      const action = studyDatasetAction(dataset);
      return {
        id: dataset.id as string,
        acronymLabel: localized(dataset.acronym, locale.value),
        nameLabel: localized(dataset.name, locale.value),
        action,
        requireIndexing: dataset.state?.requireIndexing === true,
        hint: rowHint(action),
        dataset,
      };
    })
    .sort((a, b) => a.acronymLabel.localeCompare(b.acronymLabel)),
);

/** the rows that applying does something to */
const selectable = computed(() => rows.value.filter((row) => row.hint === undefined));

const selectedRows = ref<Row[]>([]);
/** the selection, without the rows that applying does nothing to */
const selected = computed<Row[]>({
  get: () => selectedRows.value,
  set: (value) => {
    selectedRows.value = value.filter((row) => row.hint === undefined);
  },
});

const allSelected = computed(() => selectable.value.length > 0 && selected.value.length === selectable.value.length);

function onToggleAll() {
  selected.value = allSelected.value ? [] : [...selectable.value];
}

/** the initial selection, when the dialog opens or the datasets are loaded while it is open */
function reset() {
  const ids = new Set(props.selection);
  selected.value = rows.value.filter((row) => ids.has(row.id));
}

watch(show, (value) => value && reset(), { immediate: true });
watch(rows, () => show.value && reset());

function onApply() {
  emit(
    'apply',
    selected.value.map((row) => row.dataset),
  );
}
</script>
