<template>
  <q-dialog v-model="show" persistent :maximized="maximized" @before-show="initialize">
    <q-card :class="maximized ? 'column no-wrap' : 'dialog-lg'">
      <q-card-section class="row items-start no-wrap">
        <div class="text-h6">{{ id ? `${t('edit')} [${id}]` : t(target.labels.new) }}</div>
        <q-space />
        <q-btn
          flat
          dense
          round
          size="sm"
          :icon="maximized ? 'close_fullscreen' : 'open_in_full'"
          :aria-label="t(maximized ? 'exit_full_page' : 'full_page')"
          @click="maximized = !maximized"
        >
          <q-tooltip>{{ t(maximized ? 'exit_full_page' : 'full_page') }}</q-tooltip>
        </q-btn>
        <q-btn flat dense round size="sm" icon="close" :aria-label="t('close')" @click="onCancel">
          <q-tooltip>{{ t('close') }}</q-tooltip>
        </q-btn>
      </q-card-section>
      <q-separator />
      <q-card-section ref="content" :class="maximized ? 'col scroll' : 'scroll'" :style="maximized ? '' : 'max-height: 70vh'">
        <q-spinner-dots v-if="loading" color="primary" size="2em" />
        <div v-else-if="document">
          <document-logo-input
            v-if="target.withLogo"
            v-model="logo"
            :document-path="target.path"
            :disable="saving"
            class="q-mb-md"
          />
          <div v-if="withSchema" class="q-mb-lg">
            <div class="text-weight-bold">{{ t('dataset.data_schema') }} *</div>
            <div class="text-hint q-mb-sm">{{ t('dataset.data_schema_info') }}</div>
            <div class="row items-center q-gutter-sm">
              <span v-if="schema">{{ schema.studyId }} - {{ sourceText(tableSource(schema)) }}</span>
              <span v-else :class="schemaMissing ? 'text-negative' : 'text-grey-7'">
                {{ t('dataset.no_data_schema') }}
              </span>
              <q-btn
                color="primary"
                :icon="schema ? 'edit' : 'add'"
                :label="t(schema ? 'edit' : 'dataset.set_data_schema')"
                size="sm"
                :disable="saving"
                @click="showSchema = true"
              />
            </div>
            <div v-if="schemaMissing" class="text-negative text-caption q-mt-xs">
              {{ t('dataset.data_schema_required') }}
            </div>
            <dataset-table-dialog
              v-model="showSchema"
              mode="schema"
              :table="schema"
              @save="(table) => (schema = table)"
            />
          </div>
          <entity-json-form ref="form" v-model="model" :form-path="target.formPath" />
        </div>
        <div v-else>
          {{ t('document.not_found') }}
        </div>
      </q-card-section>
      <q-separator />
      <document-save-bar
        :with-comment="!!id"
        :comment-required="commentRequired"
        :saving="saving"
        :error="invalid ? t('missing_required_fields') : undefined"
        @save="onSave"
        @cancel="onCancel"
      />
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import type { AttachmentDto, DatasetDto } from 'src/models/Mica';
import DatasetTableDialog from 'src/components/datasets/DatasetTableDialog.vue';
import DocumentLogoInput from 'src/components/documents/DocumentLogoInput.vue';
import DocumentSaveBar from 'src/components/documents/DocumentSaveBar.vue';
import EntityJsonForm from 'src/components/forms/EntityJsonForm.vue';
import { useDocumentTarget, type DocumentType } from 'src/composables/useDocumentTarget';
import { modelSnapshot, useDocumentModel, type FormModel } from 'src/composables/useDocumentModel';
import { useConfirmLeave } from 'src/composables/useConfirmLeave';
import type { DocumentDto } from 'src/stores/documents';
import { notifyError } from 'src/utils/notify';
import { scrollToFirstError } from 'src/utils/html';
import { sourceText, tableSource, type DatasetTable } from 'src/utils/datasets';

interface Props {
  type: DocumentType;
  /** the document to edit, a new one when undefined */
  id?: string | undefined;
}

const props = defineProps<Props>();
const show = defineModel<boolean>({ required: true });
/** the dialog expanded to the full page */
const maximized = ref(false);
const emit = defineEmits<{ saved: [id: string] }>();
const documentsStore = useDocumentsStore();
const systemStore = useSystemStore();
const { t } = useI18n();

const { target } = useDocumentTarget(
  () => props.type,
  () => props.id ?? '',
);
const { toModel, fromModel } = useDocumentModel(() => props.type);

const form = ref<InstanceType<typeof EntityJsonForm>>();
const content = ref<ComponentPublicInstance>();
const loading = ref(true);
const saving = ref(false);
const invalid = ref(false);
const document = ref<DocumentDto>();
const model = ref<FormModel>({});
const logo = ref<AttachmentDto>();
/** a harmonized dataset cannot be created without its data schema, edited afterwards in the tables tab */
const withSchema = computed(() => !props.id && props.type === 'harmonized-dataset');
const schema = ref<DatasetTable>();
const showSchema = ref(false);
/** told after a save attempt, until a schema is set */
const schemaMissing = computed(() => invalid.value && withSchema.value && !schema.value);
/** snapshot of what was loaded, for the dirty check */
const snapshot = ref('');

const commentRequired = computed(() => systemStore.configuration.isCommentsRequiredOnDocumentSave === true);
const dirty = computed(() => show.value && !loading.value && snapshotOf() !== snapshot.value);
const { confirmLeave } = useConfirmLeave(dirty, true);

function snapshotOf() {
  return modelSnapshot({ model: model.value, logo: logo.value?.id, schema: schema.value });
}

async function initialize() {
  loading.value = true;
  invalid.value = false;
  schema.value = undefined;
  try {
    const loaded = props.id
      ? (await documentsStore.fetchDocument(target.value)).document
      : documentsStore.newDocument(props.type);
    document.value = loaded;
    model.value = toModel(loaded);
    logo.value = 'logo' in loaded ? loaded.logo : undefined;
    snapshot.value = snapshotOf();
  } catch (error) {
    document.value = undefined;
    notifyError(error);
  } finally {
    loading.value = false;
  }
}

async function onSave(comment: string | undefined) {
  const current = document.value;
  if (!current) return;
  invalid.value = !form.value?.validate() || (withSchema.value && !schema.value);
  if (invalid.value) {
    scrollToFirstError(content.value?.$el);
    return;
  }
  const dto = fromModel(current, model.value);
  if (withSchema.value && schema.value) {
    (dto as DatasetDto).protocol = { harmonizationTable: schema.value, studyTables: [], harmonizationTables: [] };
  }
  if (target.value.withLogo) {
    const withLogo = dto as { logo?: AttachmentDto | undefined };
    if (logo.value) {
      withLogo.logo = logo.value;
    } else {
      delete withLogo.logo;
    }
  }
  saving.value = true;
  try {
    const documentId = props.id
      ? (await documentsStore.saveDocument(target.value, dto, comment), props.id)
      : await documentsStore.createDocument(target.value, dto);
    show.value = false;
    emit('saved', documentId);
  } catch (error) {
    notifyError(error);
  } finally {
    saving.value = false;
  }
}

async function onCancel() {
  if (await confirmLeave()) show.value = false;
}
</script>
