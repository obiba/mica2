<template>
  <div>
    <history-table
      :commits="commits"
      :selected="viewed"
      :published-id="state?.publishedId"
      :loading="loading"
      :can-restore="canRestore"
      @view="onView"
      @diff="onDiff"
      @restore="onRestoreRequest"
    />
    <revision-panel
      v-if="viewed"
      ref="revisionCard"
      :commit="viewed"
      :loading="loadingRevision"
      class="revision q-mt-md"
    >
      <!-- a study revision has two parts, one shown at a time: the study form, its populations -->
      <template v-if="revisionStudy" #parts>
        <q-btn
          :outline="revisionPart !== 'study'"
          :unelevated="revisionPart === 'study'"
          color="primary"
          icon="book"
          :label="t('history.study')"
          size="sm"
          @click="revisionPart = 'study'"
        />
        <q-btn
          :outline="revisionPart !== 'populations'"
          :unelevated="revisionPart === 'populations'"
          color="primary"
          icon="groups"
          :label="populationsLabel"
          size="sm"
          @click="revisionPart = 'populations'"
        />
      </template>
      <slot name="revision" :document="revision" :model="revisionModel" :form-path="target.formPath">
        <study-populations-panel
          v-if="revisionStudy && revisionPart === 'populations'"
          :study="revisionStudy"
          :population-id="revisionPopulationId"
          :dce-id="revisionDceId"
          :can-edit="false"
          hide-files
          @select="onRevisionPopulationSelect"
        />
        <template v-else-if="revisionModel">
          <!-- the logo and the form of the revision, as in the View tab -->
          <document-view-panel :target="target" :document="revision as DocumentDto" />
          <!-- the timeline of the revision, as under the study form of the View tab -->
          <!-- the heading styled as the section titles of the form (h3 in the forms converted from Mica 7) -->
          <div v-if="revisionStudy && hasTimeline(revisionStudy.populations)" class="json-form-wrapper q-mt-lg">
            <h3>{{ t('study.timeline') }}</h3>
            <study-timeline
              :populations="revisionStudy.populations"
              @select="(event) => onRevisionTimelineSelect(event.populationId, event.dceId)"
            />
          </div>
        </template>
      </slot>
    </revision-panel>
    <diff-dialog
      v-model="showDiff"
      :left="diffLeft"
      :right="diffRight"
      :diff="diff"
      :loading="loadingDiff"
      :with-previous="diffWithPrevious"
      :can-restore="canRestore"
      @restore="onRestoreFields"
    />
    <confirm-dialog
      v-model="showRestore"
      :title="t('history.restore_title')"
      :text="t('history.restore_text', { date: toRestore ? getDateLabel(toRestore.date) : '' })"
      @confirm="onRestore"
    />
  </div>
</template>

<script setup lang="ts">
import axios from 'axios';
import type { ComponentPublicInstance } from 'vue';
import type { EntityStateDto, GitCommitInfoDto, StudyDto } from 'src/models/Mica';
import ConfirmDialog from 'src/components/ConfirmDialog.vue';
import DocumentViewPanel from 'src/components/documents/DocumentViewPanel.vue';
import HistoryTable from 'src/components/history/HistoryTable.vue';
import RevisionPanel from 'src/components/history/RevisionPanel.vue';
import DiffDialog from 'src/components/history/DiffDialog.vue';
import StudyPopulationsPanel from 'src/components/studies/StudyPopulationsPanel.vue';
import StudyTimeline from 'src/components/studies/StudyTimeline.vue';
import type { DocumentTarget } from 'src/composables/useDocumentTarget';
import { useDocumentHistory } from 'src/composables/useDocumentHistory';
import { useDocumentModel, type FormModel } from 'src/composables/useDocumentModel';
import type { DocumentDto } from 'src/stores/documents';
import type { ChosenField, DocumentDiff } from 'src/utils/restoreFields';
import { getDateLabel } from 'src/utils/dates';
import { notifyError } from 'src/utils/notify';
import { hasTimeline } from 'src/utils/studies';

interface Props {
  target: DocumentTarget;
  state: EntityStateDto | undefined;
  /** the document is a draft the user can edit */
  canRestore?: boolean;
}

const props = defineProps<Props>();
/** a revision was restored: the document changed */
const emit = defineEmits<{ restored: [] }>();
const { t } = useI18n();

const {
  commits,
  loading,
  fetchCommits,
  viewRevision,
  diff: fetchDiff,
  restore,
  restoreFields,
} = useDocumentHistory<object>(() => props.target);
const { toModel } = useDocumentModel(() => props.target.type);

const viewed = ref<GitCommitInfoDto>();
const revision = ref<object>();
const revisionModel = ref<FormModel>();
const loadingRevision = ref(false);
/** the number of the last View clicked */
let viewRequest = 0;
/** the revision when it is an individual study: its populations are the ones of that revision */
const revisionStudy = computed(() =>
  props.target.type === 'individual-study' && revision.value ? (revision.value as StudyDto) : undefined,
);
const populationsLabel = computed(
  () => `${t('study.populations')} (${revisionStudy.value?.populations?.length ?? 0})`,
);
/** the population shown and the event opened in the populations of the revision */
const revisionPopulationId = ref<string>();
const revisionDceId = ref<string>();
/** the part of a study revision shown, the study first on each View */
const revisionPart = ref<'study' | 'populations'>('study');

function onRevisionPopulationSelect(populationId: string, dceId?: string) {
  revisionPopulationId.value = populationId;
  revisionDceId.value = dceId;
}

/** not `revisionPanel`: a setup binding with that name would replace the `<revision-panel>` component */
const revisionCard = useTemplateRef<ComponentPublicInstance>('revisionCard');

/** an event of the timeline: the populations of the revision with that event opened, from the top
 *  of the revision (the timeline is under a tall form), as the View tab opens the Populations tab */
async function onRevisionTimelineSelect(populationId: string, dceId: string) {
  onRevisionPopulationSelect(populationId, dceId);
  revisionPart.value = 'populations';
  await nextTick();
  (revisionCard.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'start' });
}

const showDiff = ref(false);
const diffLeft = ref<GitCommitInfoDto>();
const diffRight = ref<GitCommitInfoDto>();
const diffWithPrevious = ref(false);
const diff = ref<DocumentDiff>();
const loadingDiff = ref(false);
let diffRequest: AbortController | undefined;

const showRestore = ref(false);
const toRestore = ref<GitCommitInfoDto>();

async function load() {
  const list = await fetchCommits();
  if (list.length > 0) await onView(list[0] as GitCommitInfoDto);
}

async function onView(commit: GitCommitInfoDto) {
  viewed.value = commit;
  revisionPart.value = 'study';
  revisionPopulationId.value = undefined;
  revisionDceId.value = undefined;
  loadingRevision.value = true;
  const request = ++viewRequest;
  // another View clicked meanwhile (even of the same revision): its response is the one to show
  const stillViewed = () => viewRequest === request;
  try {
    const loaded = await viewRevision(commit.commitId);
    if (!stillViewed()) return;
    revision.value = loaded;
    revisionModel.value = toModel(loaded as { content?: string });
  } catch (error) {
    if (!stillViewed()) return;
    revision.value = undefined;
    revisionModel.value = undefined;
    notifyError(error);
  } finally {
    if (stillViewed()) loadingRevision.value = false;
  }
}

async function onDiff(left: GitCommitInfoDto, right: GitCommitInfoDto, withPrevious: boolean) {
  diffLeft.value = left;
  diffRight.value = right;
  diffWithPrevious.value = withPrevious;
  diff.value = undefined;
  showDiff.value = true;
  loadingDiff.value = true;
  diffRequest?.abort();
  const request = new AbortController();
  diffRequest = request;
  // another diff asked meanwhile: its rows are the ones to show
  const stillAsked = () => diffRequest === request;
  try {
    const loaded = await fetchDiff(left.commitId, right.commitId, request.signal);
    if (stillAsked()) diff.value = loaded;
  } catch (error) {
    if (stillAsked() && !axios.isCancel(error)) notifyError(error);
  } finally {
    if (stillAsked()) loadingDiff.value = false;
  }
}

/** the diff still loading is cancelled when its dialog is closed or the page left (the loading bar stops) */
watch(showDiff, (shown) => {
  if (!shown) diffRequest?.abort();
});
onBeforeUnmount(() => diffRequest?.abort());

function onRestoreRequest(commit: GitCommitInfoDto) {
  toRestore.value = commit;
  showRestore.value = true;
}

async function onRestore() {
  if (!toRestore.value) return;
  if ((await restore(toRestore.value.commitId)) === 'updated') await onRestored();
}

/** from the diff dialog: some fields of the older revision, or the whole revision */
async function onRestoreFields(chosen: ChosenField[]) {
  if (!diffRight.value) return;
  const result = chosen.length > 0 ? await restoreFields(chosen) : await restore(diffRight.value.commitId);
  if (result === 'updated') await onRestored();
}

async function onRestored() {
  emit('restored');
  await load();
}

watch(() => props.target.path, load, { immediate: true });
</script>

<style scoped>
/* brought into view below the fixed header */
.revision {
  scroll-margin-top: 64px;
}
</style>
