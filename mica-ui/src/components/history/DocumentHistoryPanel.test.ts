import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { QBtn, Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from 'src/boot/i18n';
import type { DocumentType } from 'src/composables/useDocumentTarget';
import { documentTarget } from 'src/composables/useDocumentTarget';
import EntityJsonForm from 'src/components/forms/EntityJsonForm.vue';
import HistoryTable from 'src/components/history/HistoryTable.vue';
import StudyPopulationsPanel from 'src/components/studies/StudyPopulationsPanel.vue';
import StudyTimeline from 'src/components/studies/StudyTimeline.vue';
import DocumentHistoryPanel from './DocumentHistoryPanel.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn() },
  toServerUrl: (path: string) => path,
}));

import { api } from 'src/boot/api';

const commits = [
  { commitId: 'c2aaaaaaaa', date: '2026-12-02T10:00:00Z', author: 'admin' },
  { commitId: 'c1aaaaaaaa', date: '2026-12-01T10:00:00Z', author: 'admin' },
];

/** the latest revision has two populations, an event on the timeline; the first one has none */
const revisions: Record<string, object> = {
  c2aaaaaaaa: {
    id: 'cls',
    populations: [
      { id: 'p1', weight: 0, dataCollectionEvents: [] },
      { id: 'p2', weight: 1, dataCollectionEvents: [{ id: 'd1', weight: 0, startYear: 2001 }] },
    ],
  },
  c1aaaaaaaa: { id: 'cls' },
};

function mountPanel(type: DocumentType) {
  return mount(DocumentHistoryPanel, {
    props: { target: documentTarget(type, 'cls'), state: undefined },
    global: {
      plugins: [Quasar, i18n],
      stubs: {
        HistoryTable: true,
        DiffDialog: true,
        ConfirmDialog: true,
        EntityJsonForm: true,
        StudyPopulationsPanel: true,
        StudyTimeline: true,
      },
    },
  });
}

type Wrapper = ReturnType<typeof mountPanel>;

/** the buttons of the revision header */
function parts(wrapper: Wrapper) {
  return wrapper.findAllComponents(QBtn);
}

async function showPopulations(wrapper: Wrapper) {
  await parts(wrapper)[1]?.trigger('click');
  await flushPromises();
}

async function view(wrapper: Wrapper, index: number) {
  wrapper.getComponent(HistoryTable).vm.$emit('view', commits[index]);
  await flushPromises();
}

beforeEach(() => {
  setActivePinia(createPinia());
  // not in jsdom
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url.endsWith('/commits')) return Promise.resolve({ data: commits });
    const commitId = /\/commit\/([^/]+)\/view$/.exec(url)?.[1];
    return commitId ? Promise.resolve({ data: revisions[commitId] }) : Promise.reject(new Error(url));
  });
});

describe('DocumentHistoryPanel', () => {
  it('shows the revision in its header', async () => {
    const wrapper = mountPanel('individual-study');
    await flushPromises();
    expect(wrapper.text()).toContain('Revision c2aaaaaa');
    expect(wrapper.text()).toContain('(admin)');
  });

  it('shows the study form first, the populations of the revision on demand', async () => {
    const wrapper = mountPanel('individual-study');
    await flushPromises();
    expect(parts(wrapper).map((button) => button.props('label'))).toEqual(['Study', 'Populations (2)']);
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(true);
    expect(wrapper.findComponent(StudyPopulationsPanel).exists()).toBe(false);

    await showPopulations(wrapper);
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(false);
    const panel = wrapper.getComponent(StudyPopulationsPanel);
    expect(panel.props('study')).toEqual(revisions.c2aaaaaaaa);
    expect(panel.props('canEdit')).toBe(false);
    expect(panel.props('hideFiles')).toBe(true);
  });

  it('starts again from the study form when viewing another revision', async () => {
    const wrapper = mountPanel('individual-study');
    await flushPromises();
    await showPopulations(wrapper);
    wrapper.getComponent(StudyPopulationsPanel).vm.$emit('select', 'p2', 'd1');
    await flushPromises();
    expect(wrapper.getComponent(StudyPopulationsPanel).props('populationId')).toBe('p2');

    await view(wrapper, 1);
    expect(wrapper.findComponent(StudyPopulationsPanel).exists()).toBe(false);
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(true);

    await showPopulations(wrapper);
    const panel = wrapper.getComponent(StudyPopulationsPanel);
    expect(panel.props('study')).toEqual(revisions.c1aaaaaaaa);
    expect(panel.props('populationId')).toBeUndefined();
    expect(panel.props('dceId')).toBeUndefined();
    expect(parts(wrapper).map((button) => button.props('label'))).toEqual(['Study', 'Populations (0)']);
  });

  it('shows the timeline of the revision under its study form, when an event has a start year', async () => {
    const wrapper = mountPanel('individual-study');
    await flushPromises();
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(true);
    expect(wrapper.getComponent(StudyTimeline).props('populations')).toEqual(
      (revisions.c2aaaaaaaa as { populations: object[] }).populations,
    );
    expect(wrapper.text()).toContain('Timeline');

    await showPopulations(wrapper);
    expect(wrapper.findComponent(StudyTimeline).exists()).toBe(false);

    await view(wrapper, 1);
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(true);
    expect(wrapper.findComponent(StudyTimeline).exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Timeline');
  });

  it('opens the event of the timeline in the populations of the revision', async () => {
    const wrapper = mountPanel('individual-study');
    await flushPromises();
    wrapper.getComponent(StudyTimeline).vm.$emit('select', { populationId: 'p2', dceId: 'd1' });
    await flushPromises();

    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(false);
    const panel = wrapper.getComponent(StudyPopulationsPanel);
    expect(panel.props('study')).toEqual(revisions.c2aaaaaaaa);
    expect(panel.props('populationId')).toBe('p2');
    expect(panel.props('dceId')).toBe('d1');
    expect(parts(wrapper)[1]?.props('unelevated')).toBe(true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('shows neither populations, timeline nor buttons for an initiative (its page has no populations tab)', async () => {
    const wrapper = mountPanel('harmonization-study');
    await flushPromises();
    expect(parts(wrapper)).toHaveLength(0);
    expect(wrapper.findComponent(StudyPopulationsPanel).exists()).toBe(false);
    expect(wrapper.findComponent(StudyTimeline).exists()).toBe(false);
    expect(wrapper.findComponent(EntityJsonForm).exists()).toBe(true);
  });
});
