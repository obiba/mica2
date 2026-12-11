<template>
  <div>
    <div class="row items-center q-gutter-xs q-mb-sm">
      <q-chip
        clickable
        :outline="statusFilter !== undefined"
        color="grey-7"
        text-color="white"
        @click="setStatusFilter(undefined)"
      >
        {{ t('documents.filter.ALL') }}
      </q-chip>
      <q-chip
        v-for="filter in STATE_FILTERS"
        :key="filter"
        clickable
        :outline="statusFilter !== filter"
        color="primary"
        :text-color="statusFilter === filter ? 'white' : 'primary'"
        @click="setStatusFilter(filter)"
      >
        {{ t(`documents.filter.${filter}`) }}
      </q-chip>
      <q-space />
      <q-select
        :model-value="searchField.value"
        :options="searchFields"
        dense
        options-dense
        emit-value
        map-options
        @update:model-value="setSearchField"
      />
      <q-input
        :model-value="searchText"
        dense
        clearable
        debounce="500"
        :placeholder="t('search')"
        @update:model-value="setSearchText"
      >
        <template v-slot:append>
          <q-icon name="search" />
        </template>
      </q-input>
    </div>
    <q-banner v-if="degraded" dense rounded class="bg-warning text-dark q-mb-sm">
      <template #avatar><q-icon name="warning" /></template>
      {{ t('documents.search_degraded') }}
    </q-banner>
    <q-table
      flat
      v-model:pagination="pagination"
      :rows="rows"
      :columns="columns"
      :rows-per-page-options="ROWS_PER_PAGE"
      row-key="id"
      :loading="loading"
      binary-state-sort
      @request="onRequest"
    >
      <template v-slot:body-cell-id="props">
        <q-td key="id" :props="props">
          <router-link :to="`${target.routeBase}/${props.value}`" class="text-primary">{{ props.value }}</router-link>
        </q-td>
      </template>
      <template v-slot:body-cell-name="props">
        <q-td key="name" :props="props">
          <div v-for="name in props.value" :key="name.lang">
            <q-badge color="primary" class="q-mr-sm">{{ name.lang }}</q-badge>
            {{ name.value }}
          </div>
        </q-td>
      </template>
      <template v-slot:body-cell-request="props">
        <q-td key="request" :props="props">
          <data-access-request-link :request="props.value" />
        </q-td>
      </template>
      <template v-slot:body-cell-status="props">
        <q-td key="status" :props="props">
          <document-status-badge :state="props.value" />
        </q-td>
      </template>
    </q-table>
  </div>
</template>

<script setup lang="ts">
import type { QTableProps } from 'quasar';
import DocumentStatusBadge from 'src/components/documents/DocumentStatusBadge.vue';
import DataAccessRequestLink from 'src/components/projects/DataAccessRequestLink.vue';
import { isStateFilter, STATE_FILTERS, type StateFilter } from 'src/composables/useDocumentState';
import type { DocumentTarget } from 'src/composables/useDocumentTarget';
import type { DocumentSummary } from 'src/stores/documents';
import { ROWS_PER_PAGE } from 'src/utils/constants';
import { getDateLabel } from 'src/utils/dates';
import { notifyError } from 'src/utils/notify';
import { fieldQuery, searchQuery } from 'src/utils/persons';

interface Props {
  /** the target of the type, the id is not used */
  target: DocumentTarget;
}

const props = defineProps<Props>();
const documentsStore = useDocumentsStore();
const systemStore = useSystemStore();
const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();

const loading = ref(false);
/** the rows of the current page */
const rows = ref<DocumentSummary[]>([]);
/** the current page came from the database, the search engine having failed */
const degraded = ref(false);

/** the state filter, carried by the `status` route query so that the statistics summary can link here */
const statusFilter = computed<StateFilter | undefined>(() =>
  isStateFilter(route.query.status) ? route.query.status : undefined,
);

function setStatusFilter(filter: StateFilter | undefined) {
  const query = { ...route.query };
  if (filter) query.status = filter;
  else delete query.status;
  // a new filter opens on the first page
  delete query.page;
  router.replace({ query });
}

/** the free text search, carried by the `q` route query, searched by the server */
const searchText = computed(() => (typeof route.query.q === 'string' ? route.query.q : ''));

function setSearchText(text: string | number | null) {
  const query = { ...route.query };
  if (text) query.q = String(text);
  else delete query.q;
  // a new search text opens on the first page
  delete query.page;
  router.replace({ query });
}

/** the fields the search can be restricted to, the projects have a title instead of an acronym and a name */
const searchFields = computed(() => [
  { value: 'all', label: t('documents.search_all'), localized: false },
  { value: 'id', label: 'ID', localized: false },
  ...(props.target.type === 'project'
    ? [{ value: 'title', label: t('documents.search_title'), localized: true }]
    : [
        { value: 'acronym', label: t('acronym'), localized: true },
        { value: 'name', label: t('name'), localized: true },
      ]),
]);

/** the field the search is restricted to, carried by the `field` route query */
const searchField = computed(
  () => searchFields.value.find((field) => field.value === route.query.field) ?? searchFields.value[0]!,
);

function setSearchField(field: string) {
  const query = { ...route.query };
  if (field !== 'all') query.field = field;
  else delete query.field;
  router.replace({ query });
}

/** the search query of the text restricted to the field, the localized fields in the language of the sort */
function documentsQuery(): string | undefined {
  const query = searchQuery(searchText.value);
  if (!query) return undefined;
  return fieldQuery(query, searchField.value.value, searchField.value.localized, sortLanguage.value);
}

const columns = computed(() => [
  { name: 'id', label: 'ID', field: 'id', sortable: true, align: 'left' as const },
  {
    name: 'name',
    label: props.target.type === 'project' ? t('documents.search_title') : t('name'),
    field: (row: DocumentSummary) => row.name ?? row.title ?? [],
    sortable: true,
    align: 'left' as const,
    // the titles (projects) can be long
    style: 'white-space: normal',
  },
  // the research projects may come from a data access request
  ...(props.target.type === 'project'
    ? [
        {
          name: 'request',
          label: t('data_access_request.title'),
          field: 'request',
          sortable: false,
          align: 'left' as const,
        },
      ]
    : []),
  { name: 'status', label: t('status'), field: 'state', sortable: false, align: 'left' as const },
  {
    name: 'lastUpdated',
    label: t('last_modified'),
    field: (row: DocumentSummary) => row.timestamps?.lastUpdate,
    format: (lastUpdate: string | undefined) => getDateLabel(lastUpdate),
    sortable: true,
    align: 'left' as const,
  },
]);

type Pagination = NonNullable<QTableProps['pagination']>;

/** the first page in the order of the ids; `rowsNumber` keeps the table in server mode (paged and sorted by the server) */
function defaultPagination(): Pagination {
  return { sortBy: 'id', descending: false, page: 1, rowsPerPage: ROWS_PER_PAGE[0]!, rowsNumber: 0 };
}

const pagination = ref<Pagination>(defaultPagination());

/** the pagination carried by the `page`, `size`, `sort` and `desc` route queries, so that Back finds the list as left */
function routePagination(): Pagination {
  const { page, size, sort, desc } = route.query;
  const pagination = defaultPagination();
  const pageNumber = Number(page);
  if (Number.isInteger(pageNumber) && pageNumber > 1) pagination.page = pageNumber;
  if (ROWS_PER_PAGE.includes(Number(size))) pagination.rowsPerPage = Number(size);
  if (columns.value.some((column) => column.sortable && column.name === sort)) pagination.sortBy = sort as string;
  pagination.descending = desc === 'true';
  return pagination;
}

/** puts the pagination in the route queries, the default values left out: the list follows the route */
function setRoutePagination({ page, rowsPerPage, sortBy, descending }: Pagination) {
  const query = { ...route.query };
  const values = {
    page: page !== 1 && page,
    size: rowsPerPage !== ROWS_PER_PAGE[0] && rowsPerPage,
    sort: sortBy !== 'id' && sortBy,
    desc: descending,
  };
  Object.entries(values).forEach(([key, value]) => {
    if (value) query[key] = String(value);
    else delete query[key];
  });
  void router.replace({ query });
}

/**
 * the language of the localized sort: the UI language if configured, else the first configured one, the search
 * index having the sort fields of the configured languages only
 */
const sortLanguage = computed(() =>
  systemStore.languages.includes(locale.value) ? locale.value : (systemStore.languages[0] ?? 'en'),
);

/** the field of the search index a column sorts on, the search plugin sorts on its case-insensitive sub-field if any */
function sortField(sortBy: string | null | undefined): string {
  if (sortBy === 'name') {
    return props.target.type === 'project' ? `title.${sortLanguage.value}` : `name.${sortLanguage.value}`;
  }
  if (sortBy === 'lastUpdated') return 'lastModifiedDate';
  return 'id';
}

/** counts the requests, only the response of the latest one is applied */
let lastRequest = 0;

/** loads the page, a page past the end (fewer documents than before) is replaced by the last page */
async function request(next: Pagination) {
  const current = ++lastRequest;
  const { page = 1, rowsPerPage = ROWS_PER_PAGE[0]!, sortBy, descending } = next;
  loading.value = true;
  try {
    const result = await documentsStore.fetchPage(props.target, {
      query: documentsQuery(),
      from: (page - 1) * rowsPerPage,
      limit: rowsPerPage,
      sort: sortField(sortBy),
      order: descending ? 'desc' : 'asc',
      filter: statusFilter.value,
    });
    if (current !== lastRequest) return;
    const lastPage = Math.max(1, Math.ceil(result.total / rowsPerPage));
    if (result.list.length === 0 && page > lastPage) {
      // never an empty page: still loading, the last page is asked instead
      await request({ ...next, page: lastPage });
      return;
    }
    rows.value = result.list;
    degraded.value = result.degraded;
    // the database lists by id whatever the sort asked
    pagination.value = { ...next, rowsNumber: result.total, ...(result.degraded ? { sortBy: 'id' } : {}) };
  } catch (error) {
    if (current === lastRequest) notifyError(error);
  } finally {
    if (current === lastRequest) loading.value = false;
  }
}

/** a page, a sort or a page size asked by the table, through the route: a new sort keeps the current page */
function onRequest({ pagination: next }: { pagination: Pagination }) {
  const sorted = next.sortBy !== pagination.value.sortBy || next.descending !== pagination.value.descending;
  setRoutePagination(sorted ? { ...next, page: pagination.value.page ?? 1 } : next);
}

/** reloads the current page */
function load() {
  return request(pagination.value);
}

// the list follows the route: a new type opens on the page of the route queries (Back), else on its first page in the
// order of the ids; a new filter or search text opens on the first page (no `page` query), a new search field, language,
// page, page size or sort on the page of the route queries
watch(
  () => ({
    type: props.target.type,
    path: route.path,
    status: statusFilter.value,
    text: searchText.value,
    query: documentsQuery(),
    language: sortLanguage.value,
    pagination: JSON.stringify(routePagination()),
  }),
  (now, before) => {
    if (!before || now.type !== before.type) {
      rows.value = [];
      degraded.value = false;
      // the controls of the previous type are not kept, should the request fail or the user page before it answers
      pagination.value = routePagination();
      void request(pagination.value);
    } else if (now.path === before.path && JSON.stringify(now) !== JSON.stringify(before)) {
      void request(routePagination());
    }
    // else the list is being left, or nothing the list depends on changed (a search field without a text)
  },
  { immediate: true },
);

defineExpose({ load });
</script>
