import type { MaybeRefOrGetter } from 'vue';
import { api } from 'src/boot/api';
import type { DatasetDto } from 'src/models/Mica';
import { DRAFT } from 'src/composables/useDocumentState';

/** the datasets of an individual study (`collected`) or of a harmonization initiative (`harmonized`) */
export type StudyDatasetsKind = 'collected' | 'harmonized';

/** what applying a dataset does: index it, publish it, or nothing (under review or to delete) */
export type StudyDatasetAction = 'index' | 'publish' | 'skip';

/** a dataset that could not be indexed or published, with the error of its request */
export interface StudyDatasetFailure {
  id: string;
  error: unknown;
}

export interface StudyDatasetsResult {
  /** the datasets sent for indexing, which runs in the background on the server */
  indexed: string[];
  published: string[];
  failed: StudyDatasetFailure[];
}

/**
 * A dataset that requires indexing (its study's populations or events order changed) is indexed again:
 * whatever its status, its published version is in the search, the changes waiting for publication are not.
 * Then the rule of the former administration: a published dataset without changes is indexed again,
 * a draft one (never published, or with changes) is published, the others are left as they are.
 */
export function studyDatasetAction(dataset: DatasetDto): StudyDatasetAction {
  const state = dataset.state;
  if (state?.requireIndexing === true) return 'index';
  if (state?.publishedTag !== undefined && (state.revisionsAhead ?? 0) === 0) return 'index';
  if (state?.revisionStatus === DRAFT) return 'publish';
  return 'skip';
}

/**
 * Indexes the published version of datasets again, and clears their "requires indexing" flag.
 * The indexing runs in the background on the server: the request returns once it is scheduled.
 */
export async function indexDatasets(kind: StudyDatasetsKind, ids: string[]): Promise<void> {
  await api.put(`/draft/${kind}-datasets/_index`, null, { params: { id: ids }, paramsSerializer: { indexes: null } });
}

/**
 * The datasets of a study that the user can publish, and their indexing or publication.
 * Nothing is notified: `load` throws its error, `apply` returns the failed datasets.
 */
export function useStudyDatasets(kind: MaybeRefOrGetter<StudyDatasetsKind>, studyId: MaybeRefOrGetter<string>) {
  /** the datasets of the study that the user can publish */
  const datasets = ref<DatasetDto[]>([]);
  const loading = ref(false);
  /** an indexing or a publication is running */
  const running = ref(false);

  /** the published datasets to index again after a change of the study (populations or events order) */
  const requireIndexing = computed(() => datasets.value.filter((dataset) => dataset.state?.requireIndexing === true));

  function listPath() {
    return `/draft/${toValue(kind)}-datasets`;
  }

  /** the number of the last load: an earlier one (another study) that answers late is ignored */
  let lastLoad = 0;

  async function load() {
    const current = ++lastLoad;
    loading.value = true;
    try {
      const response = await api.get<DatasetDto[]>(listPath(), { params: { study: toValue(studyId) } });
      if (current !== lastLoad) return;
      datasets.value = (response.data ?? []).filter((dataset) => dataset.permissions?.publish === true);
    } finally {
      if (current === lastLoad) loading.value = false;
    }
  }

  /** no datasets (another document, or a study not published): a load still running is ignored */
  function clear() {
    lastLoad++;
    datasets.value = [];
    loading.value = false;
  }

  async function index(ids: string[]): Promise<StudyDatasetFailure[]> {
    if (ids.length === 0) return [];
    try {
      await indexDatasets(toValue(kind), ids);
      return [];
    } catch (error) {
      return ids.map((id) => ({ id, error }));
    }
  }

  /** one request per dataset, there is no batch publication */
  async function publish(ids: string[]): Promise<{ published: string[]; failed: StudyDatasetFailure[] }> {
    const results = await Promise.allSettled(
      ids.map((id) => api.put(`/draft/${toValue(kind)}-dataset/${encodeURIComponent(id)}/_publish`)),
    );
    const published: string[] = [];
    const failed: StudyDatasetFailure[] = [];
    results.forEach((result, i) => {
      const id = ids[i] as string;
      if (result.status === 'fulfilled') published.push(id);
      else failed.push({ id, error: result.reason });
    });
    return { published, failed };
  }

  /** indexes or publishes the selected datasets, as `studyDatasetAction` says; the others are ignored */
  async function apply(selected: DatasetDto[]): Promise<StudyDatasetsResult> {
    const ids = (action: StudyDatasetAction) =>
      selected.filter((dataset) => studyDatasetAction(dataset) === action).map((dataset) => dataset.id as string);
    const toIndex = ids('index');
    running.value = true;
    try {
      const [indexFailures, publication] = await Promise.all([index(toIndex), publish(ids('publish'))]);
      const indexFailed = new Set(indexFailures.map((failure) => failure.id));
      return {
        indexed: toIndex.filter((id) => !indexFailed.has(id)),
        published: publication.published,
        failed: [...indexFailures, ...publication.failed],
      };
    } finally {
      running.value = false;
    }
  }

  return { datasets, loading, running, requireIndexing, load, clear, apply };
}
