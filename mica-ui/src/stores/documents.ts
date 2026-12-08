import { defineStore } from 'pinia';
import { api } from 'src/boot/api';
import type {
  DataAccessRequestSummaryDto,
  DatasetDto,
  EntityStateDto,
  LocalizedStringDto,
  NetworkDto,
  ProjectDto,
  StudyDto,
  TimestampsDto,
} from 'src/models/Mica';
import type { DocumentTarget, DocumentType } from 'src/composables/useDocumentTarget';

/** the draft documents that share the pages of this app */
export type DocumentDto = NetworkDto | StudyDto | DatasetDto | ProjectDto;

/** what the documents lists give, enough for a table */
export interface DocumentSummary {
  id?: string | undefined;
  name?: LocalizedStringDto[] | undefined;
  title?: LocalizedStringDto[] | undefined;
  timestamps?: TimestampsDto | undefined;
  state?: EntityStateDto | undefined;
  /** the data access request a project comes from */
  request?: DataAccessRequestSummaryDto | undefined;
}

export interface LoadedDocument {
  document: DocumentDto;
  /** the state is served apart from the DTO for some types (studies) */
  state: EntityStateDto | undefined;
}

/** a page of a documents list, as asked to the server */
export interface DocumentsPageRequest {
  query?: string | undefined;
  from: number;
  limit: number;
  /** the field of the search index to sort on */
  sort: string;
  order: 'asc' | 'desc';
  /** the state filter, all the documents if not given */
  filter?: string | undefined;
}

/** a page of a documents list */
export interface DocumentsPage {
  list: DocumentSummary[];
  /** the count of the documents of all the pages */
  total: number;
  /** listed from the database, the search engine having failed: no query nor sort applied, sorted by id */
  degraded: boolean;
}

type ListResponse = DocumentSummary[] | Record<string, unknown>;

/** the projects list is wrapped ({projects: [...], total}), the others are plain lists */
function unwrap(target: DocumentTarget, data: ListResponse): DocumentSummary[] {
  return Array.isArray(data) ? data : ((data[target.listKey ?? ''] as DocumentSummary[] | undefined) ?? []);
}

export const useDocumentsStore = defineStore('documents', () => {
  /** a page of the documents of the type, with the total count */
  async function fetchPage(target: DocumentTarget, request: DocumentsPageRequest): Promise<DocumentsPage> {
    const { query, filter, ...paging } = request;
    const response = await api.get<ListResponse>(target.listPath, {
      params: { ...target.listParams, ...(query ? { query } : {}), ...(filter ? { filter } : {}), ...paging },
    });
    const data = response.data;
    const list = unwrap(target, data);
    // the total is a header of the plain lists, a field of the wrapped one
    const total = Number(Array.isArray(data) ? response.headers?.['x-total-count'] : data.total);
    return {
      list,
      total: Number.isFinite(total) ? total : request.from + list.length,
      degraded: response.headers?.['x-search-degraded'] === 'true',
    };
  }

  /** the first documents of the type, for the selection dialogs */
  async function fetchDocuments(
    target: DocumentTarget,
    query?: string,
    from: number = 0,
    limit: number = 1000,
    order: string = 'asc',
    sort: string = 'id',
  ): Promise<DocumentSummary[]> {
    const response = await api.get<ListResponse>(target.listPath, {
      params: { ...target.listParams, ...(query ? { query } : {}), from, limit, order, sort },
    });
    return unwrap(target, response.data);
  }

  async function fetchState(target: DocumentTarget): Promise<EntityStateDto | undefined> {
    if (!target.statePath) return undefined;
    return (await api.get<DocumentSummary>(target.statePath)).data.state;
  }

  async function fetchDocument(target: DocumentTarget): Promise<LoadedDocument> {
    const document = (await api.get<DocumentDto>(target.path)).data;
    const state = 'state' in document && document.state ? document.state : await fetchState(target);
    return { document, state };
  }

  /** a document to be created */
  function newDocument(type: DocumentType): DocumentDto {
    switch (type) {
      case 'network':
        return {
          name: [],
          acronym: [],
          description: [],
          investigators: [],
          contacts: [],
          attachments: [],
          studyIds: [],
          studySummaries: [],
          memberships: [],
          networkIds: [],
          networkSummaries: [],
          membershipSortOrder: [],
          published: false,
        };
      case 'individual-study':
      case 'harmonization-study': {
        const study: StudyDto = {
          name: [],
          acronym: [],
          objectives: [],
          populations: [],
          memberships: [],
          membershipSortOrder: [],
          attributes: [],
          published: false,
        };
        // the server makes a harmonization initiative only of a study that has an initiative
        if (type === 'harmonization-study') study.initiative = { studyTables: [], harmonizationTables: [] };
        return study;
      }
      case 'collected-dataset':
      case 'harmonized-dataset':
        return { name: [], acronym: [], description: [], entityType: 'Participant', attributes: [], published: false };
      case 'project':
        return { title: [], summary: [], published: false };
    }
  }

  /** creates the document, resolves to its id */
  async function createDocument(target: DocumentTarget, dto: DocumentDto): Promise<string> {
    const response = await api.post(target.collectionPath, dto);
    const location: string = response.headers['location'] ?? '';
    return location.substring(location.lastIndexOf('/') + 1);
  }

  /** saves the document, the response is the one of the type (a study one tells the potential conflicts) */
  async function saveDocument(
    target: DocumentTarget,
    dto: DocumentDto,
    comment?: string,
    params: Record<string, string | boolean> = {},
  ): Promise<unknown> {
    return (await api.put(target.path, dto, { params: comment ? { ...params, comment } : params })).data;
  }

  /** a link to the draft document for people without an account, expiring at a date (YYYY-MM-DD) or never */
  async function shareDocument(target: DocumentTarget, expire?: string): Promise<string> {
    return (await api.put<string>(`${target.path}/_share`, null, { params: expire ? { expire } : {} })).data;
  }

  return {
    fetchPage,
    fetchDocuments,
    fetchDocument,
    fetchState,
    newDocument,
    createDocument,
    saveDocument,
    shareDocument,
  };
});
