import { beforeEach, describe, expect, it } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { QSelect, Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from 'src/boot/i18n';
import { useSystemStore } from 'src/stores/system';
import type { FormModel } from 'src/composables/useDocumentModel';
import PersonForm from './PersonForm.vue';

/** the form, its v-model wired as a parent would */
async function mountForm(modelValue: FormModel) {
  // the json form may emit while mounting, before the wrapper is assigned
  let wrapper: VueWrapper | undefined = undefined;
  wrapper = mount(PersonForm, {
    props: {
      modelValue,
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
