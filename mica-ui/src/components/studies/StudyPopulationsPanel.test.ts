import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { QBtn, Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from 'src/boot/i18n';
import type { StudyDto } from 'src/models/Mica';
import EntityJsonForm from 'src/components/forms/EntityJsonForm.vue';
import MoveToPosition from './MoveToPosition.vue';
import StudyPopulationsPanel from './StudyPopulationsPanel.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn() },
  toServerUrl: (path: string) => path,
}));

const study = {
  id: 'cls',
  populations: [
    {
      id: 'p1',
      weight: 0,
      dataCollectionEvents: [
        { id: 'd1', weight: 0, startYear: 2000 },
        { id: 'd2', weight: 1, startYear: 2001 },
        { id: 'd3', weight: 2, startYear: 2002 },
      ],
    },
  ],
} as unknown as StudyDto;

function mountPanel(dceId?: string, hideFiles = false) {
  return mount(StudyPopulationsPanel, {
    props: { study, populationId: 'p1', dceId, canEdit: false, hideFiles },
    global: {
      plugins: [Quasar, i18n],
      stubs: { EntityJsonForm: true, StudyTimeline: true, RouterLink: true },
    },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('StudyPopulationsPanel', () => {
  it('renders the form of the expanded event only', () => {
    const forms = mountPanel('d2').findAllComponents(EntityJsonForm);
    expect(forms.map((form) => form.props('formPath'))).toEqual([
      '/config/population/form',
      '/config/data-collection-event/form',
    ]);
  });

  it('renders no event form when none is expanded', () => {
    const forms = mountPanel().findAllComponents(EntityJsonForm);
    expect(forms.map((form) => form.props('formPath'))).toEqual(['/config/population/form']);
  });

  it('links each event to its files', () => {
    expect(folderButtons(mountPanel())).toHaveLength(3);
  });

  it('has no link to the event files when they are hidden', () => {
    expect(folderButtons(mountPanel(undefined, true))).toHaveLength(0);
  });
});

function folderButtons(wrapper: ReturnType<typeof mountPanel>) {
  return wrapper.findAllComponents(QBtn).filter((button) => button.props('icon') === 'folder');
}

/** two populations, the first one with its events out of id order (d3 first) and a gap in the weights */
const editedStudy = {
  id: 'cls',
  populations: [
    {
      id: 'p1',
      weight: 0,
      dataCollectionEvents: [
        { id: 'd1', weight: 3, startYear: 2000 },
        { id: 'd2', weight: 5, startYear: 2001 },
        { id: 'd3', weight: 1, startYear: 2002 },
      ],
    },
    { id: 'p2', weight: 1, dataCollectionEvents: [] },
  ],
} as unknown as StudyDto;

/** p1 shown, selected unless `selected` is empty */
function mountEditable(canEdit = true, selected: { populationId?: string } = { populationId: 'p1' }) {
  return mount(StudyPopulationsPanel, {
    props: { study: editedStudy, ...selected, canEdit },
    global: {
      plugins: [Quasar, i18n],
      stubs: { EntityJsonForm: true, StudyTimeline: true, StudyPopulationDialog: true, RouterLink: true },
    },
  });
}

/** the moves to a typed position: the population first, then the events in order */
function moves(wrapper: ReturnType<typeof mountEditable>) {
  return wrapper.findAllComponents(MoveToPosition);
}

/** the ids and weights of the events of the first population of the study, in order */
function eventIds(changed: StudyDto) {
  return (changed.populations?.[0]?.dataCollectionEvents ?? []).map((dce) => [dce.id, dce.weight]);
}

describe('StudyPopulationsPanel positions', () => {
  beforeEach(() => {
    // not in jsdom: the event moved is brought into view
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('CSS', { escape: (value: string) => value });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the positions and the ids as text when read-only', () => {
    const wrapper = mountEditable(false);
    expect(moves(wrapper)).toHaveLength(0);
    expect(wrapper.findAll('.event-position').map((item) => item.text())).toEqual(['1.', '2.', '3.']);
    expect(wrapper.findAll('.event-item').map((item) => item.find('.q-item__label--caption').text())).toEqual([
      'ID d3 · 2002 – ongoing',
      'ID d1 · 2000 – ongoing',
      'ID d2 · 2001 – ongoing',
    ]);
    expect(wrapper.find('.text-h6').text()).toBe('1. p1');
    expect(wrapper.text()).toContain('ID p1');
    // grey, not read as part of the names
    expect(wrapper.find('.text-h6 > span').classes()).toContain('text-hint');
    expect(wrapper.findAll('.event-position').every((item) => item.classes('text-hint'))).toBe(true);
  });

  it('moves an event to the position typed, the weights renumbered', () => {
    const wrapper = mountEditable();
    const [, first, second, third] = moves(wrapper);
    expect([first, second, third].map((move) => move?.props('position'))).toEqual([1, 2, 3]);
    // d3, at position 1, moved to 3
    first?.vm.$emit('move', 3);
    const [[changed, params]] = wrapper.emitted('change') as [[StudyDto, Record<string, boolean>]];
    expect(eventIds(changed)).toEqual([
      ['d1', 0],
      ['d2', 1],
      ['d3', 2],
    ]);
    expect(params).toEqual({ weightChanged: true });
  });

  it('moves the population to the position typed', () => {
    const wrapper = mountEditable();
    const [population] = moves(wrapper);
    // the number in front of the name of the population
    expect(wrapper.find('.text-h6').text()).toBe('1. p1');
    expect(population?.props()).toMatchObject({ position: 1, count: 2, inherit: true });
    population?.vm.$emit('move', 2);
    const [[changed]] = wrapper.emitted('change') as [[StudyDto, Record<string, boolean>]];
    expect(changed.populations?.map((item) => [item.id, item.weight])).toEqual([
      ['p2', 0],
      ['p1', 1],
    ]);
  });

  it('selects the population moved when none was, so that it stays shown', () => {
    const wrapper = mountEditable(true, {});
    moves(wrapper)[0]?.vm.$emit('move', 2);
    expect(wrapper.emitted('select')).toEqual([['p1', undefined]]);
    expect(wrapper.emitted('change')).toHaveLength(1);
  });

  it('does not select the population moved when one already is', () => {
    const wrapper = mountEditable();
    moves(wrapper)[0]?.vm.$emit('move', 2);
    expect(wrapper.emitted('select')).toBeUndefined();
  });

  it('does not save a move to the same position', () => {
    const wrapper = mountEditable();
    const [population, first] = moves(wrapper);
    population?.vm.$emit('move', 1);
    first?.vm.$emit('move', 1);
    expect(wrapper.emitted('change')).toBeUndefined();
  });

  it('highlights the event moved once the study is reloaded with it there', async () => {
    const wrapper = mountEditable();
    moves(wrapper)[1]?.vm.$emit('move', 3);
    const [[changed]] = wrapper.emitted('change') as [[StudyDto, Record<string, boolean>]];
    await wrapper.setProps({ study: changed });
    await nextTick();
    expect(wrapper.find('[data-dce="d3"]').classes()).toContain('moved');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('highlights nothing when the study is reloaded unchanged (the save failed)', async () => {
    const wrapper = mountEditable();
    moves(wrapper)[1]?.vm.$emit('move', 3);
    await wrapper.setProps({ study: { ...editedStudy } });
    expect(wrapper.findAll('.moved')).toHaveLength(0);
  });
});
