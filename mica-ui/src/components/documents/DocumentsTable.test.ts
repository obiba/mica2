import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { QBanner, QTable, Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { reactive } from 'vue';
import { i18n } from 'src/boot/i18n';
import type { DocumentType } from 'src/composables/useDocumentTarget';
import { documentTarget } from 'src/composables/useDocumentTarget';
import type { MicaConfigDto } from 'src/models/Mica';
import DocumentsTable from './DocumentsTable.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn() },
  toServerUrl: (path: string) => path,
}));

vi.mock('src/utils/notify', () => ({ notifyError: vi.fn() }));

/** the route query (status, q, field), replaced by the component */
const route = reactive<{ query: Record<string, string> }>({ query: {} });

vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({ replace: ({ query }: { query: Record<string, string> }) => (route.query = query) }),
}));

import { api } from 'src/boot/api';

const get = api.get as unknown as ReturnType<typeof vi.fn>;

interface Pending {
  params: Record<string, unknown>;
  /** answers with the rows and the total, from the database if degraded */
  respond: (ids: string[], total: number, degraded?: boolean) => Promise<void>;
}

/** the requests not answered yet, in the order they were sent */
let pending: Pending[] = [];

function setLocale(locale: string) {
  const global = i18n.global as unknown as { locale: string | { value: string } };
  if (typeof global.locale === 'string') global.locale = locale;
  else global.locale.value = locale;
}

beforeEach(() => {
  setActivePinia(createPinia());
  useSystemStore().configuration = { languages: ['fr', 'de'] } as MicaConfigDto;
  setLocale('en');
  route.query = {};
  pending = [];
  get.mockReset();
  get.mockImplementation(
    (_path: string, { params }: { params: Record<string, unknown> }) =>
      new Promise((resolve) => {
        pending.push({
          params,
          respond: async (ids, total, degraded = false) => {
            resolve({
              data: ids.map((id) => ({ id })),
              headers: { 'x-total-count': String(total), ...(degraded ? { 'x-search-degraded': 'true' } : {}) },
            });
            await flushPromises();
          },
        });
      }),
  );
});

// the tables of the previous tests would react to the route and language reset, sending requests
enableAutoUnmount(afterEach);

afterEach(() => setLocale('en'));

function mountTable(type: DocumentType = 'network') {
  return mount(DocumentsTable, {
    props: { target: documentTarget(type, '') },
    global: { plugins: [Quasar, i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  });
}

type Wrapper = ReturnType<typeof mountTable>;

/** the last request sent, to answer */
async function last(): Promise<Pending> {
  await flushPromises();
  const request = pending[pending.length - 1];
  if (!request) throw new Error('no request sent');
  return request;
}

function ids(count: number, first = 1): string[] {
  return Array.from({ length: count }, (_, i) => `n${first + i}`);
}

function table(wrapper: Wrapper) {
  return wrapper.findComponent(QTable);
}

function shownIds(wrapper: Wrapper): string[] {
  return (table(wrapper).props('rows') as { id: string }[]).map((row) => row.id);
}

/** what the table asks: a page, a sort, a page size */
async function ask(wrapper: Wrapper, pagination: Record<string, unknown>) {
  table(wrapper).vm.$emit('request', { pagination: { ...table(wrapper).props('pagination'), ...pagination } });
  await flushPromises();
}

/** a table on the page 3 of 50 networks */
async function onPage3() {
  const wrapper = mountTable();
  await (await last()).respond(ids(10), 50);
  await ask(wrapper, { page: 3 });
  await (await last()).respond(ids(10, 21), 50);
  return wrapper;
}

describe('DocumentsTable', () => {
  it('asks the first page in the order of the ids, with the total', async () => {
    const wrapper = mountTable();
    const request = await last();
    expect(request.params).toEqual({ from: 0, limit: 10, sort: 'id', order: 'asc' });
    await request.respond(ids(10), 1234);
    expect(shownIds(wrapper)).toEqual(ids(10));
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 1, rowsNumber: 1234 });
    expect(table(wrapper).props('rowsPerPageOptions')).toEqual([10, 25, 50, 100]);
    // a sorted column toggles between ascending and descending, never back to unsorted
    expect(table(wrapper).props('binaryStateSort')).toBe(true);
  });

  it('asks the page shown, the server paging the documents', async () => {
    const wrapper = await onPage3();
    expect(pending[1]!.params).toMatchObject({ from: 20, limit: 10 });
    expect(shownIds(wrapper)).toEqual(ids(10, 21));
  });

  it('sorts the names in the UI language if configured, else in the first configured language', async () => {
    const wrapper = await onPage3();
    // English is not configured (fr, de): the first configured language
    await ask(wrapper, { sortBy: 'name', descending: true, page: 1 });
    // the sort keeps the current page
    expect((await last()).params).toMatchObject({ sort: 'name.fr', order: 'desc', from: 20 });
    await (await last()).respond(ids(10, 21), 50);

    // the language changes the sort field: the current page is asked again
    useSystemStore().configuration = { languages: ['en', 'fr'] } as MicaConfigDto;
    expect((await last()).params).toMatchObject({ sort: 'name.en', from: 20 });
    await (await last()).respond(ids(10, 21), 50);
    setLocale('fr');
    expect((await last()).params).toMatchObject({ sort: 'name.fr', from: 20 });
  });

  it('sorts the projects on their title, the last modified on the date', async () => {
    const wrapper = mountTable('project');
    await (await last()).respond(ids(10), 50);
    await ask(wrapper, { sortBy: 'name', descending: false });
    expect(get).toHaveBeenLastCalledWith('/draft/projects', {
      params: expect.objectContaining({ sort: 'title.fr', order: 'asc' }),
    });
    await (await last()).respond(ids(10), 50);
    await ask(wrapper, { sortBy: 'lastUpdated', descending: true });
    expect(get).toHaveBeenLastCalledWith('/draft/projects', {
      params: expect.objectContaining({ sort: 'lastModifiedDate', order: 'desc' }),
    });
  });

  it('goes back to the first page on a new status filter or search text', async () => {
    const wrapper = await onPage3();
    route.query = { status: 'NOT_PUBLISHED' };
    expect((await last()).params).toMatchObject({ filter: 'NOT_PUBLISHED', from: 0 });
    await (await last()).respond(ids(10), 30);
    await ask(wrapper, { page: 2 });
    await (await last()).respond(ids(10, 11), 30);
    route.query = { status: 'NOT_PUBLISHED', q: 'cohort' };
    expect((await last()).params).toMatchObject({ filter: 'NOT_PUBLISHED', query: 'cohort*', from: 0 });
  });

  it('keeps the page on a new search field with a text, does not search again without a text', async () => {
    const wrapper = await onPage3();
    const sent = pending.length;
    route.query = { ...route.query, field: 'acronym' };
    await flushPromises();
    expect(pending).toHaveLength(sent);

    route.query = { ...route.query, field: 'acronym', q: 'abc' };
    await (await last()).respond(ids(10, 21), 50);
    await ask(wrapper, { page: 3 });
    await (await last()).respond(ids(10, 21), 50);
    route.query = { ...route.query, field: 'name', q: 'abc' };
    expect((await last()).params).toMatchObject({ from: 20 });
    expect((await last()).params.query).toContain('name.');
  });

  it('never shows an empty page: a page past the end is replaced by the last page', async () => {
    const wrapper = mountTable();
    await (await last()).respond(ids(10), 50);
    route.query = { ...route.query, field: 'acronym', q: 'abc' };
    await (await last()).respond(ids(10), 50);
    await ask(wrapper, { page: 3 });
    await (await last()).respond(ids(10, 21), 50);
    // the field change keeps the page 3, the search finds 12 documents: 2 pages
    route.query = { ...route.query, field: 'name', q: 'abc' };
    const pastTheEnd = await last();
    expect(pastTheEnd.params).toMatchObject({ from: 20 });
    await pastTheEnd.respond([], 12);
    expect(shownIds(wrapper)).toEqual(ids(10, 21));
    expect(table(wrapper).props('loading')).toBe(true);
    const lastPage = await last();
    expect(lastPage.params).toMatchObject({ from: 10, limit: 10 });
    await lastPage.respond(ids(2, 11), 12);
    expect(shownIds(wrapper)).toEqual(ids(2, 11));
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 2, rowsNumber: 12 });
    expect(table(wrapper).props('loading')).toBe(false);
  });

  it('shows an empty first page when nothing is found', async () => {
    const wrapper = mountTable();
    await (await last()).respond([], 0);
    expect(pending).toHaveLength(1);
    expect(shownIds(wrapper)).toEqual([]);
  });

  it('applies the response of the latest request only', async () => {
    const wrapper = mountTable();
    await (await last()).respond(ids(10), 50);
    await ask(wrapper, { page: 2 });
    const slow = await last();
    await ask(wrapper, { page: 3 });
    const fast = await last();
    await fast.respond(ids(10, 21), 50);
    await slow.respond(ids(10, 11), 50);
    expect(shownIds(wrapper)).toEqual(ids(10, 21));
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 3 });
    expect(table(wrapper).props('loading')).toBe(false);
  });

  it('shows the banner and the id sort when the documents come from the database', async () => {
    const wrapper = await onPage3();
    await ask(wrapper, { sortBy: 'name', descending: true });
    await (await last()).respond(ids(10, 21), 50, true);
    expect(wrapper.findComponent(QBanner).exists()).toBe(true);
    expect(table(wrapper).props('pagination')).toMatchObject({ sortBy: 'id', descending: true, page: 3 });
  });

  it('opens another type on its first page in the order of the ids, still paged by the server', async () => {
    const wrapper = await onPage3();
    await ask(wrapper, { sortBy: 'name', descending: true });
    await (await last()).respond(ids(10, 21), 50);
    // another type is opened from the menu: a route without the queries of the previous list
    route.query = {};
    await wrapper.setProps({ target: documentTarget('collected-dataset', '') });
    const request = await last();
    expect(request.params).toEqual({ from: 0, limit: 10, sort: 'id', order: 'asc' });
    await request.respond(ids(10), 2000);
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 1, sortBy: 'id', rowsNumber: 2000 });
  });

  it('drops the pagination of the previous type at once, even if the new list fails', async () => {
    const wrapper = await onPage3();
    await ask(wrapper, { sortBy: 'name', descending: true });
    await (await last()).respond(ids(10, 21), 50);
    // another type is opened from the menu: a route without the queries of the previous list
    route.query = {};
    await wrapper.setProps({ target: documentTarget('collected-dataset', '') });
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 1, sortBy: 'id', descending: false, rowsNumber: 0 });
    const sent = pending.length;
    get.mockRejectedValueOnce(new Error('down'));
    await ask(wrapper, { page: 1 });
    expect(pending).toHaveLength(sent);
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 1, sortBy: 'id', rowsNumber: 0 });
    expect(shownIds(wrapper)).toEqual([]);
  });

  it('keeps the page, size and sort in the route queries, and opens on them (Back)', async () => {
    const wrapper = await onPage3();
    await ask(wrapper, { sortBy: 'lastUpdated', descending: true, rowsPerPage: 25 });
    await (await last()).respond(ids(25, 51), 100);
    expect(route.query).toEqual({ page: '3', size: '25', sort: 'lastUpdated', desc: 'true' });
    wrapper.unmount();
    mountTable();
    expect((await last()).params).toEqual({ from: 50, limit: 25, sort: 'lastModifiedDate', order: 'desc' });
  });

  it('never changes the route on a response, a navigation away or a search may be pending', async () => {
    const wrapper = await onPage3();
    await ask(wrapper, { page: 4 });
    const query = route.query;
    await (await last()).respond(ids(10, 31), 50);
    expect(route.query).toBe(query);
  });

  it('follows the route queries of the same list: menu entry, Back and Forward', async () => {
    const wrapper = await onPage3();
    // the menu entry of the list shown
    route.query = {};
    expect((await last()).params).toMatchObject({ from: 0, sort: 'id' });
    await (await last()).respond(ids(10), 50);
    expect(table(wrapper).props('pagination')).toMatchObject({ page: 1 });
    // Forward
    route.query = { page: '3' };
    expect((await last()).params).toMatchObject({ from: 20 });
  });

  it('reloads the current page when asked (studies import)', async () => {
    const wrapper = await onPage3();
    void (wrapper.vm as unknown as { load: () => Promise<void> }).load();
    expect((await last()).params).toMatchObject({ from: 20 });
  });
});
