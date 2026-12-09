import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { QSelect, Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from 'src/boot/i18n';
import { useSystemStore } from 'src/stores/system';
import type { FormModel } from 'src/composables/useDocumentModel';
import type { PersonDto } from 'src/models/Mica';
import InstitutionSearch from './InstitutionSearch.vue';
import PersonForm from './PersonForm.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn() },
  toServerUrl: (path: string) => path,
}));

import { api } from 'src/boot/api';

/** the form, its v-model wired as a parent would */
async function mountForm(modelValue: FormModel, readonly = false) {
  // the json form may emit while mounting, before the wrapper is assigned
  let wrapper: VueWrapper | undefined = undefined;
  wrapper = mount(PersonForm, {
    props: {
      modelValue,
      readonly,
      'onUpdate:modelValue': (model: FormModel) => wrapper?.setProps({ modelValue: model }),
    },
    global: { plugins: [Quasar, i18n] },
  });
  await flushPromises();
  return wrapper;
}

/** the title is the only typeahead of the form (its label is a header, not the QSelect label) */
function titleSelect(wrapper: VueWrapper) {
  const select = wrapper.findAllComponents(QSelect).find((s) => s.classes().includes('q-typeahead'));
  if (!select) throw new Error('no Title select');
  return select;
}

function model(wrapper: VueWrapper): FormModel {
  return (wrapper.props() as { modelValue: FormModel }).modelValue;
}

beforeEach(() => {
  setActivePinia(createPinia());
  useSystemStore().configuration.languages = ['en', 'fr'];
  vi.mocked(api.get).mockReset();
});

describe('PersonForm institution search', () => {
  const mcgill: PersonDto = {
    lastName: 'Roe',
    institution: {
      name: [
        { lang: 'en', value: 'McGill University' },
        { lang: 'fr', value: 'Université McGill' },
      ],
      department: [{ lang: 'en', value: 'Epidemiology' }],
      address: { street: [], city: [{ lang: 'en', value: 'Montreal' }], zip: 'H3A', country: { iso: 'CAN', name: [] } },
    },
    studyMemberships: [],
    networkMemberships: [],
  };

  function searchSelect(wrapper: VueWrapper) {
    return wrapper.findComponent(InstitutionSearch).findComponent(QSelect);
  }

  /** types the text in the search (QSelect.filter() does nothing on an unfocused field: its handler is called) */
  async function search(select: ReturnType<typeof searchSelect>, text: string) {
    const onFilter = select.props('onFilter') as (text: string, update: (fn: () => void) => void, abort: () => void) => void;
    onFilter(text, (fn) => fn(), () => undefined);
    await flushPromises();
  }

  it('fills in the institution fields with the institution chosen, replacing the ones entered', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { total: 2, persons: [mcgill, { ...mcgill, lastName: 'Poe' }] } });
    const wrapper = await mountForm({ lastName: 'Doe', institution: { name: { en: 'Mc' }, department: { en: 'Other' } } });
    const select = searchSelect(wrapper);
    await search(select, 'mcg');
    expect(api.get).toHaveBeenCalledWith('/draft/persons/_search', {
      params: { query: 'institution.name.en.analyzed:mcg*', from: 0, limit: 100, sort: 'lastName', order: 'asc' },
    });
    const options = select.props('options') as { label: string }[];
    expect(options.map((o) => o.label)).toEqual(['McGill University - Epidemiology']);

    select.vm.$emit('update:modelValue', options[0]);
    await flushPromises();
    expect(model(wrapper)).toEqual({
      lastName: 'Doe',
      institution: {
        name: { en: 'McGill University', fr: 'Université McGill' },
        department: { en: 'Epidemiology' },
        address: { street: {}, city: { en: 'Montreal' }, zip: 'H3A', country: 'CAN' },
      },
    });
  });

  it('lists nothing when the search engine failed and returned all the persons', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { total: 1, persons: [mcgill] },
      headers: { 'x-search-degraded': 'true' },
    });
    const wrapper = await mountForm({ lastName: 'Doe' });
    const select = searchSelect(wrapper);
    await search(select, 'xyz');
    expect(api.get).toHaveBeenCalledOnce();
    expect(select.props('options')).toEqual([]);
  });

  it('is not shown on a read-only form', async () => {
    const wrapper = await mountForm({ lastName: 'Doe' }, true);
    expect(wrapper.findComponent(InstitutionSearch).exists()).toBe(false);
  });
});

describe('PersonForm title', () => {
  it('suggests the usual titles', async () => {
    const wrapper = await mountForm({ lastName: 'Doe' });
    const options = titleSelect(wrapper).props('options') as { value: string }[];
    expect(options.map((o) => o.value)).toEqual(['Dr.', 'Prof.']);
  });

  it('shows a title that is not one of the suggestions', async () => {
    const wrapper = await mountForm({ title: 'Data Manager', lastName: 'Doe' });
    expect((titleSelect(wrapper).find('input').element as HTMLInputElement).value).toBe('Data Manager');
  });

  it('keeps a typed title when the field is left without Enter or Tab', async () => {
    const wrapper = await mountForm({ lastName: 'Doe' });
    const input = titleSelect(wrapper).find('input');
    await input.setValue('Assoc. Prof.');
    await input.trigger('blur');
    await flushPromises();
    expect(model(wrapper)).toMatchObject({ title: 'Assoc. Prof.', lastName: 'Doe' });
    expect((titleSelect(wrapper).find('input').element as HTMLInputElement).value).toBe('Assoc. Prof.');
  });

  it.each([
    ['Enter', 13],
    ['Tab', 9],
  ])('keeps a typed title on %s', async (_key, keyCode) => {
    const wrapper = await mountForm({ lastName: 'Doe' });
    const input = titleSelect(wrapper).find('input');
    await input.setValue('Assoc. Prof.');
    await input.trigger('keydown', { keyCode });
    await input.trigger('blur');
    await flushPromises();
    expect(model(wrapper).title).toBe('Assoc. Prof.');
  });

  it('removes the title when the typed text is erased', async () => {
    const wrapper = await mountForm({ title: 'Dr.', lastName: 'Doe' });
    await titleSelect(wrapper).find('input').setValue('');
    await flushPromises();
    expect(model(wrapper).title).toBeUndefined();
    expect(model(wrapper).lastName).toBe('Doe');
  });
});
