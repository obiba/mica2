<template>
  <div>
    <history-table :commits="commits" :selected="viewed" :loading="loading" @view="onView" @diff="onDiff" />
    <revision-panel v-if="viewed" :commit="viewed" :loading="loadingRevision" class="q-mt-md">
      <person-form v-if="revision" :model-value="toPersonModel(revision)" readonly />
    </revision-panel>
    <diff-dialog
      v-model="showDiff"
      :left="diffLeft"
      :right="diffRight"
      :diff="diff"
      :loading="loadingDiff"
      :with-previous="diffWithPrevious"
    />
  </div>
</template>

<script setup lang="ts">
import axios from 'axios';
import type { GitCommitInfoDto, PersonDto } from 'src/models/Mica';
import HistoryTable from 'src/components/history/HistoryTable.vue';
import RevisionPanel from 'src/components/history/RevisionPanel.vue';
import DiffDialog from 'src/components/history/DiffDialog.vue';
import PersonForm from 'src/components/persons/PersonForm.vue';
import { useDocumentHistory } from 'src/composables/useDocumentHistory';
import type { DocumentDiff } from 'src/utils/restoreFields';
import { notifyError } from 'src/utils/notify';
import { toPersonModel } from 'src/utils/persons';

interface Props {
  id: string;
}

const props = defineProps<Props>();

// as the legacy admin app: the revisions can be viewed and compared, not restored
const {
  commits,
  loading,
  fetchCommits,
  viewRevision,
  diff: fetchDiff,
} = useDocumentHistory<PersonDto>(() => ({
  path: `/draft/person/${props.id}`,
}));

const viewed = ref<GitCommitInfoDto>();
const revision = ref<PersonDto>();
const loadingRevision = ref(false);
/** the number of the last View clicked */
let viewRequest = 0;

const showDiff = ref(false);
const diffLeft = ref<GitCommitInfoDto>();
const diffRight = ref<GitCommitInfoDto>();
const diffWithPrevious = ref(false);
const diff = ref<DocumentDiff>();
const loadingDiff = ref(false);
let diffRequest: AbortController | undefined;

async function load() {
  const list = await fetchCommits();
  if (list.length > 0) await onView(list[0] as GitCommitInfoDto);
}

async function onView(commit: GitCommitInfoDto) {
  viewed.value = commit;
  loadingRevision.value = true;
  const request = ++viewRequest;
  // another View clicked meanwhile (even of the same revision): its response is the one to show
  const stillViewed = () => viewRequest === request;
  try {
    const loaded = await viewRevision(commit.commitId);
    if (stillViewed()) revision.value = loaded;
  } catch (error) {
    if (!stillViewed()) return;
    revision.value = undefined;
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

watch(() => props.id, load, { immediate: true });
</script>
