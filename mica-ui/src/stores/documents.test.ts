import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { api } from 'src/boot/api';
import { documentTarget } from 'src/composables/useDocumentTarget';
import { useDocumentsStore } from './documents';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const mocked = api as unknown as Record<'get' | 'post' | 'put', ReturnType<typeof vi.fn>>;
const state = { revisionStatus: 'DRAFT', revisionsAhead: 0, requireIndexing: false };

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
});

describe('documents store', () => {
  it('lists the first documents from the list path of the type', async () => {
    mocked.get.mockResolvedValueOnce({ data: [{ id: 'a' }] });
    const list = await useDocumentsStore().fetchDocuments(documentTarget('individual-study', ''));
    expect(mocked.get).toHaveBeenCalledWith('/draft/study-states', {
      params: { type: 'individual-study', from: 0, limit: 1000, order: 'asc', sort: 'id' },
    });
    expect(list).toEqual([{ id: 'a' }]);
  });

  it('unwraps the projects list', async () => {
    const request = { id: 'dar1', status: 'APPROVED', viewable: true };
    mocked.get.mockResolvedValueOnce({ data: { from: 0, limit: 1000, total: 1, projects: [{ id: 'p1', request }] } });
    const list = await useDocumentsStore().fetchDocuments(documentTarget('project', ''));
    expect(mocked.get).toHaveBeenCalledWith('/draft/projects', {
      params: { from: 0, limit: 1000, order: 'asc', sort: 'id' },
    });
    expect(list).toEqual([{ id: 'p1', request }]);
  });

  it('fetches a page with the total of the header', async () => {
    mocked.get.mockResolvedValueOnce({ data: [{ id: 'a' }], headers: { 'x-total-count': '1234' } });
    const page = await useDocumentsStore().fetchPage(documentTarget('harmonization-study', ''), {
      query: 'name.en:x*',
      from: 20,
      limit: 10,
      sort: 'name.en.sort',
      order: 'desc',
      filter: 'NOT_PUBLISHED',
    });
    expect(mocked.get).toHaveBeenCalledWith('/draft/study-states', {
      params: {
        type: 'harmonization-study',
        query: 'name.en:x*',
        filter: 'NOT_PUBLISHED',
        from: 20,
        limit: 10,
        sort: 'name.en.sort',
        order: 'desc',
      },
    });
    expect(page).toEqual({ list: [{ id: 'a' }], total: 1234, degraded: false });
  });

  it('fetches a page without query nor filter when not given', async () => {
    mocked.get.mockResolvedValueOnce({ data: [], headers: { 'x-total-count': '0' } });
    await useDocumentsStore().fetchPage(documentTarget('network', ''), {
      from: 0,
      limit: 10,
      sort: 'id',
      order: 'asc',
    });
    expect(mocked.get).toHaveBeenCalledWith('/draft/networks', {
      params: { from: 0, limit: 10, sort: 'id', order: 'asc' },
    });
  });

  it('fetches a page of projects with the total of the body', async () => {
    mocked.get.mockResolvedValueOnce({ data: { from: 10, limit: 10, total: 15, projects: [{ id: 'p11' }] } });
    const page = await useDocumentsStore().fetchPage(documentTarget('project', ''), {
      from: 10,
      limit: 10,
      sort: 'title.en',
      order: 'asc',
    });
    expect(page).toEqual({ list: [{ id: 'p11' }], total: 15, degraded: false });
  });

  it('tells when the page comes from the database, the search engine having failed', async () => {
    mocked.get.mockResolvedValueOnce({
      data: [{ id: 'a' }],
      headers: { 'x-total-count': '1', 'x-search-degraded': 'true' },
    });
    const page = await useDocumentsStore().fetchPage(documentTarget('network', ''), {
      from: 0,
      limit: 10,
      sort: 'name.en.sort',
      order: 'asc',
    });
    expect(page.degraded).toBe(true);
  });

  it('reads the state from the document when it carries it', async () => {
    mocked.get.mockResolvedValueOnce({ data: { id: 'net1', name: [], state } });
    const loaded = await useDocumentsStore().fetchDocument(documentTarget('network', 'net1'));
    expect(mocked.get).toHaveBeenCalledTimes(1);
    expect(loaded.document.id).toBe('net1');
    expect(loaded.state).toEqual(state);
  });

  it('fetches the state of a study apart', async () => {
    mocked.get.mockResolvedValueOnce({ data: { id: 's1', name: [] } });
    mocked.get.mockResolvedValueOnce({ data: { id: 's1', state } });
    const loaded = await useDocumentsStore().fetchDocument(documentTarget('individual-study', 's1'));
    expect(mocked.get).toHaveBeenNthCalledWith(1, '/draft/individual-study/s1');
    expect(mocked.get).toHaveBeenNthCalledWith(2, '/draft/study-state/s1');
    expect(loaded.state).toEqual(state);
  });

  it('makes a new harmonization initiative with an initiative, an individual study without', () => {
    const store = useDocumentsStore();
    expect(store.newDocument('harmonization-study')).toMatchObject({
      initiative: { studyTables: [], harmonizationTables: [] },
    });
    expect(store.newDocument('individual-study')).not.toHaveProperty('initiative');
  });

  it('creates and saves through the target paths', async () => {
    mocked.post.mockResolvedValueOnce({ headers: { location: 'http://x/ws/draft/collected-datasets/ds1' } });
    mocked.put.mockResolvedValueOnce({});
    const store = useDocumentsStore();
    const target = documentTarget('collected-dataset', 'ds1');
    const dto = store.newDocument('collected-dataset');
    expect(dto).toMatchObject({ entityType: 'Participant', name: [] });
    expect(await store.createDocument(target, dto)).toBe('ds1');
    expect(mocked.post).toHaveBeenCalledWith('/draft/collected-datasets', dto);
    await store.saveDocument(target, dto, 'why');
    expect(mocked.put).toHaveBeenCalledWith('/draft/collected-dataset/ds1', dto, { params: { comment: 'why' } });
  });
});
