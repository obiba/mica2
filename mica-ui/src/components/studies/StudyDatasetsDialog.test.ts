import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { QBtn, QCheckbox, Quasar } from 'quasar';
import { i18n } from 'src/boot/i18n';
import type { DatasetDto, EntityStateDto } from 'src/models/Mica';
import StudyDatasetsDialog from './StudyDatasetsDialog.vue';

function dataset(id: string, state: Partial<EntityStateDto>): DatasetDto {
  return {
    id,
    name: [{ lang: 'en', value: `${id} name` }],
    acronym: [{ lang: 'en', value: id }],
    description: [],
    entityType: 'Participant',
    attributes: [],
    permissions: { publish: true },
    state: { revisionsAhead: 0, revisionStatus: 'DRAFT', ...state },
  };
}

// listed by acronym: a-published, b-new, c-review
const PUBLISHED = dataset('a-published', { publishedTag: '3', requireIndexing: true });
const NEW = dataset('b-new', {});
const UNDER_REVIEW = dataset('c-review', { publishedTag: '3', revisionsAhead: 1, revisionStatus: 'UNDER_REVIEW' });

function mountDialog(props: { selection?: string[]; disable?: boolean; canIndex?: boolean } = {}) {
  return mount(StudyDatasetsDialog, {
    props: { modelValue: true, kind: 'collected', datasets: [UNDER_REVIEW, NEW, PUBLISHED], ...props },
    global: {
      plugins: [Quasar, i18n],
      stubs: { QDialog: { template: '<div><slot /></div>' } },
    },
  });
}

/** the header checkbox first, then one per row */
function checkboxes(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAllComponents(QCheckbox);
}

function applyButton(wrapper: ReturnType<typeof mountDialog>) {
  const button = wrapper.findAllComponents(QBtn).find((btn) => String(btn.props('label')).startsWith('Apply'));
  if (!button) throw new Error('no Apply button');
  return button;
}

describe('StudyDatasetsDialog', () => {
  it('lists the datasets with what applying does to each', () => {
    const wrapper = mountDialog();
    const rows = wrapper.findAll('tbody tr').map((row) => row.text());
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('a-published');
    expect(rows[0]).toContain('Index');
    expect(rows[0]).toContain('Requires indexing');
    expect(rows[1]).toContain('Publish');
    expect(rows[2]).toContain('None');
    expect(checkboxes(wrapper).map((box) => box.props('disable'))).toEqual([false, false, false, true]);
  });

  it('lets a dataset under review that requires indexing be selected, to index it', () => {
    const flagged = dataset('d-flagged', {
      publishedTag: '3',
      revisionsAhead: 1,
      revisionStatus: 'UNDER_REVIEW',
      requireIndexing: true,
    });
    const wrapper = mount(StudyDatasetsDialog, {
      props: { modelValue: true, kind: 'collected', datasets: [flagged], selection: ['d-flagged'] },
      global: { plugins: [Quasar, i18n], stubs: { QDialog: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.find('tbody tr').text()).toContain('Index');
    expect(checkboxes(wrapper).map((box) => box.props('modelValue'))).toEqual([true, true]);
  });

  it('opens with the given datasets selected, except those left as they are', () => {
    const wrapper = mountDialog({ selection: ['a-published', 'c-review'] });
    expect(checkboxes(wrapper).map((box) => box.props('modelValue'))).toEqual([false, true, false, false]);
    expect(applyButton(wrapper).props('label')).toBe('Apply (1)');
  });

  it('selects all the datasets that applying changes, then none', async () => {
    const wrapper = mountDialog();
    await checkboxes(wrapper)[0]?.vm.$emit('update:modelValue', true);
    await nextTick();
    expect(checkboxes(wrapper).map((box) => box.props('modelValue'))).toEqual([true, true, true, false]);
    await checkboxes(wrapper)[0]?.vm.$emit('update:modelValue', false);
    await nextTick();
    expect(applyButton(wrapper).props('label')).toBe('Apply (0)');
  });

  it('emits the selected datasets on apply', async () => {
    const wrapper = mountDialog({ selection: ['b-new'] });
    await checkboxes(wrapper)[1]?.vm.$emit('update:modelValue', true);
    await nextTick();
    await applyButton(wrapper).trigger('click');
    expect(wrapper.emitted('apply')?.[0]?.[0]).toEqual([NEW, PUBLISHED]);
  });

  it('lets a user who cannot index select the datasets to publish only', async () => {
    const wrapper = mountDialog({ canIndex: false, selection: ['a-published', 'b-new'] });
    expect(checkboxes(wrapper).map((box) => box.props('disable'))).toEqual([false, true, false, true]);
    expect(checkboxes(wrapper).map((box) => box.props('modelValue'))).toEqual([true, false, true, false]);
    await checkboxes(wrapper)[0]?.vm.$emit('update:modelValue', false);
    await checkboxes(wrapper)[0]?.vm.$emit('update:modelValue', true);
    await nextTick();
    await applyButton(wrapper).trigger('click');
    expect(wrapper.emitted('apply')?.[0]?.[0]).toEqual([NEW]);
  });

  it('cannot apply without a selection, or while disabled', () => {
    expect(applyButton(mountDialog()).props('disable')).toBe(true);
    expect(applyButton(mountDialog({ selection: ['b-new'], disable: true })).props('disable')).toBe(true);
    expect(applyButton(mountDialog({ selection: ['b-new'] })).props('disable')).toBe(false);
  });
});
