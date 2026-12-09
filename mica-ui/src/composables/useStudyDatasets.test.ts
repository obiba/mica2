import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from 'src/boot/api';
import type { DatasetDto, EntityStateDto } from 'src/models/Mica';
import { studyDatasetAction, useStudyDatasets } from './useStudyDatasets';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const mocked = api as unknown as Record<'get' | 'post' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

function dataset(id: string, state: Partial<EntityStateDto>, publish = true): DatasetDto {
  return {
    id,
    name: [],
    acronym: [],
    description: [],
    entityType: 'Participant',
    attributes: [],
    permissions: { publish },
    state: { revisionsAhead: 0, revisionStatus: 'DRAFT', ...state },
  };
}

const PUBLISHED = dataset('published', { publishedTag: '3' });
const CHANGED = dataset('changed', { publishedTag: '3', revisionsAhead: 2 });
const NEW = dataset('new', {});
const UNDER_REVIEW = dataset('under-review', { publishedTag: '3', revisionsAhead: 1, revisionStatus: 'UNDER_REVIEW' });
const TO_DELETE = dataset('to-delete', { revisionStatus: 'DELETED' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('studyDatasetAction', () => {
  it('indexes a published dataset without changes, whatever its status', () => {
    expect(studyDatasetAction(PUBLISHED)).toBe('index');
    expect(studyDatasetAction(dataset('x', { publishedTag: '3', revisionStatus: 'UNDER_REVIEW' }))).toBe('index');
  });

  it('publishes a draft dataset, never published or with changes', () => {
    expect(studyDatasetAction(NEW)).toBe('publish');
    expect(studyDatasetAction(CHANGED)).toBe('publish');
  });

  it('indexes a dataset that requires indexing, whatever its status and changes', () => {
    const flagged = { publishedTag: '3', revisionsAhead: 1, requireIndexing: true };
    expect(studyDatasetAction(dataset('x', { ...flagged, revisionStatus: 'UNDER_REVIEW' }))).toBe('index');
    expect(studyDatasetAction(dataset('x', { ...flagged, revisionStatus: 'DELETED' }))).toBe('index');
    expect(studyDatasetAction(dataset('x', flagged))).toBe('index');
  });

  it('leaves a dataset under review or to delete', () => {
    expect(studyDatasetAction(UNDER_REVIEW)).toBe('skip');
    expect(studyDatasetAction(TO_DELETE)).toBe('skip');
  });
});

describe('useStudyDatasets', () => {
  it('loads the datasets of the study that the user can publish', async () => {
    const readOnly = dataset('read-only', {}, false);
    const flagged = dataset('flagged', { publishedTag: '3', requireIndexing: true });
    mocked.get.mockResolvedValueOnce({ data: [PUBLISHED, readOnly, flagged] });
    const { datasets, requireIndexing, load } = useStudyDatasets('collected', 'cls');
    await load();
    expect(mocked.get).toHaveBeenCalledWith('/draft/collected-datasets', { params: { study: 'cls' } });
    expect(datasets.value.map((d) => d.id)).toEqual(['published', 'flagged']);
    expect(requireIndexing.value.map((d) => d.id)).toEqual(['flagged']);
  });

  it('keeps the datasets of the last load when an earlier one answers late', async () => {
    let answerFirst: (value: unknown) => void = () => undefined;
    mocked.get
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce({ data: [NEW] });
    const { datasets, loading, load } = useStudyDatasets('collected', 'cls');
    const first = load();
    await load();
    answerFirst({ data: [PUBLISHED] });
    await first;
    expect(datasets.value.map((d) => d.id)).toEqual(['new']);
    expect(loading.value).toBe(false);
  });

  it('ignores a load that answers after the datasets were cleared', async () => {
    let answer: (value: unknown) => void = () => undefined;
    mocked.get.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { datasets, loading, load, clear } = useStudyDatasets('collected', 'cls');
    const pending = load();
    clear();
    expect(loading.value).toBe(false);
    answer({ data: [PUBLISHED] });
    await pending;
    expect(datasets.value).toEqual([]);
    expect(loading.value).toBe(false);
  });

  it('indexes in one request and publishes one dataset per request', async () => {
    mocked.put.mockResolvedValue({ status: 204 });
    const { running, apply } = useStudyDatasets('harmonized', 'init');
    const pending = apply([PUBLISHED, NEW, CHANGED, UNDER_REVIEW, TO_DELETE]);
    expect(running.value).toBe(true);
    const result = await pending;
    expect(running.value).toBe(false);
    expect(mocked.put).toHaveBeenCalledTimes(3);
    expect(mocked.put).toHaveBeenCalledWith('/draft/harmonized-datasets/_index', null, {
      params: { id: ['published'] },
      paramsSerializer: { indexes: null },
    });
    expect(mocked.put).toHaveBeenCalledWith('/draft/harmonized-dataset/new/_publish');
    expect(mocked.put).toHaveBeenCalledWith('/draft/harmonized-dataset/changed/_publish');
    expect(result).toEqual({ indexed: ['published'], published: ['new', 'changed'], failed: [] });
  });

  it('returns the datasets that failed and goes on with the others', async () => {
    const forbidden = new Error('403');
    const unreachable = new Error('Opal unreachable');
    mocked.put.mockImplementation((path: string) => {
      if (path.endsWith('/_index')) return Promise.reject(forbidden);
      if (path.includes('/new/')) return Promise.reject(unreachable);
      return Promise.resolve({ status: 204 });
    });
    const { running, apply } = useStudyDatasets('collected', 'cls');
    const result = await apply([PUBLISHED, NEW, CHANGED]);
    expect(running.value).toBe(false);
    expect(result).toEqual({
      indexed: [],
      published: ['changed'],
      failed: [
        { id: 'published', error: forbidden },
        { id: 'new', error: unreachable },
      ],
    });
  });

  it('sends no request for datasets left as they are', async () => {
    const { apply } = useStudyDatasets('collected', 'cls');
    expect(await apply([UNDER_REVIEW, TO_DELETE])).toEqual({ indexed: [], published: [], failed: [] });
    expect(mocked.put).not.toHaveBeenCalled();
  });
});
