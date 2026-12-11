import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { i18n } from 'src/boot/i18n';
import networkForm from '../../../test/fixtures/network-form.json';
import dceSchema from '../../../../mica-core/src/main/resources/config/data-collection-event-form/schema-mandatory.json';
import dceDefinition from '../../../../mica-core/src/main/resources/config/data-collection-event-form/definition-mandatory.json';
import projectSchema from '../../../../mica-core/src/main/resources/config/project-form/schema.json';
import projectUischema from '../../../../mica-core/src/main/resources/config/project-form/uischema.json';
import dceUischema from '../../../../mica-core/src/main/resources/config/data-collection-event-form/uischema-mandatory.json';
import studySchema from '../../../../mica-core/src/main/resources/config/study-form/schema-mandatory.json';
import studyUischema from '../../../../mica-core/src/main/resources/config/study-form/uischema-mandatory.json';
import EntityJsonForm from './EntityJsonForm.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn() },
  toServerUrl: (path: string) => path,
}));

import { api } from 'src/boot/api';
import { useSystemStore } from 'src/stores/system';
import { useFormsStore } from 'src/stores/forms';

function mountForm(props: { modelValue: Record<string, unknown>; readonly?: boolean }) {
  return mount(EntityJsonForm, {
    props: { formPath: '/config/network/form', ...props },
    global: { plugins: [Quasar, i18n] },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
  useSystemStore().configuration.languages = ['en', 'fr'];
  useFormsStore().clear();
  vi.mocked(api.get).mockResolvedValue({ data: networkForm });
});

describe('EntityJsonForm', () => {
  it('renders the network form served by Mica (mandatory part + custom part)', async () => {
    const wrapper = mountForm({
      modelValue: { website: 'https://example.org', _name: { en: 'Net' }, _acronym: { en: 'N' }, _description: { en: 'd' } },
    });
    await flushPromises();
    expect(api.get).toHaveBeenCalledWith('/config/network/form', { params: { locale: 'en' } });
    const text = wrapper.text();
    expect(text).toContain('General Information');
    expect(text).toContain('Name');
    expect(text).toContain('Acronym');
    expect(text).toContain('Description');
    expect(text).toContain('Website');
    const website = wrapper.findAll('input').find((i) => (i.element as HTMLInputElement).value === 'https://example.org');
    expect(website).toBeDefined();
  });

  it('reports the missing required fields once validated', async () => {
    const wrapper = mountForm({ modelValue: { website: '' } });
    await flushPromises();
    // hidden until validate() is called
    expect(wrapper.emitted('update:errors')).toBeDefined();
    const form = wrapper.vm as unknown as { validate: () => boolean };
    expect(form.validate()).toBe(false);
    await flushPromises();
    expect(wrapper.text()).toContain('This field is required');
  });

  it('accepts a complete document', async () => {
    const wrapper = mountForm({
      modelValue: { _name: { en: 'Net', fr: 'Rés' }, _acronym: { en: 'N', fr: 'N' }, _description: { en: 'd', fr: 'd' } },
    });
    await flushPromises();
    const form = wrapper.vm as unknown as { validate: () => boolean };
    expect(form.validate()).toBe(true);
  });

  it('shows the messages of its controls stored with the form', async () => {
    const schema = JSON.parse(networkForm.schema);
    schema.properties.website.pattern = '^https?://\\S+$';
    vi.mocked(api.get).mockResolvedValue({
      data: {
        ...networkForm,
        schema: JSON.stringify(schema),
        translations: JSON.stringify({ en: { 'website.error.pattern': 'Must start with http:// or https://' } }),
      },
    });
    const wrapper = mountForm({ modelValue: { website: 'not a url' } });
    await flushPromises();
    const form = wrapper.vm as unknown as { validate: () => boolean };
    expect(form.validate()).toBe(false);
    await flushPromises();
    expect(wrapper.text()).toContain('Must start with http:// or https://');
    expect(wrapper.text()).not.toContain('expected format');
  });

  it('says what the Opal server field of a study expects, by default', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { type: 'Study', schema: JSON.stringify(studySchema), definition: JSON.stringify(studyUischema) },
    });
    const wrapper = mount(EntityJsonForm, {
      props: { formPath: '/config/individual-study/form', modelValue: { _opal: 'httpt' } },
      global: { plugins: [Quasar, i18n] },
    });
    await flushPromises();
    const form = wrapper.vm as unknown as { validate: () => boolean };
    expect(form.validate()).toBe(false);
    await flushPromises();
    expect(wrapper.text()).toContain('Must start with http:// or https://');
    expect(wrapper.text()).not.toContain('expected format');
  });

  it.each([
    ['a form saved with the form builder', dceUischema],
    ['an angular-schema-form one (Mica 7)', dceDefinition],
  ])('checks the end year of a data collection event, %s', async (_label, definition) => {
    vi.mocked(api.get).mockResolvedValue({
      data: { type: 'DataCollectionEvent', schema: JSON.stringify(dceSchema), definition: JSON.stringify(definition) },
    });
    const wrapper = mount(EntityJsonForm, {
      props: { formPath: '/config/data-collection-event/form', modelValue: {} },
      global: { plugins: [Quasar, i18n] },
    });
    const valid = async (years: Record<string, number>) => {
      await wrapper.setProps({ modelValue: { _id: 'e', _name: { en: 'E', fr: 'E' }, ...years } });
      await flushPromises();
      return (wrapper.vm as unknown as { validate: () => boolean }).validate();
    };
    await flushPromises();
    expect(await valid({ _startYear: 2019, _endYear: 2021 })).toBe(true);
    expect(await valid({ _startYear: 2021, _endYear: 2019 })).toBe(false);
  });

  it('refuses a project end date before its start date, with its own message', async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: { type: 'Project', schema: JSON.stringify(projectSchema), definition: JSON.stringify(projectUischema) },
    });
    const wrapper = mount(EntityJsonForm, {
      props: { formPath: '/config/project/form', modelValue: { name: 'P', startDate: '2026-12-31', endDate: '2026-12-01' } },
      global: { plugins: [Quasar, i18n] },
    });
    await flushPromises();
    const form = wrapper.vm as unknown as { validate: () => boolean; errors: { message: string }[] };
    expect(form.validate()).toBe(false);
    // the t() tokens are resolved by the server: here the keys are left as they are
    expect(form.errors.map((error) => error.message)).toEqual(['research-project.default.status.end-before-start']);
    await wrapper.setProps({ modelValue: { name: 'P', startDate: '2026-12-01', endDate: '2026-12-31' } });
    await flushPromises();
    expect(form.validate()).toBe(true);
  });

  it('opens the links to other sites in a new tab, not in place of the form', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const wrapper = mountForm({ modelValue: {} });
    await flushPromises();
    // a link of a form text, as rendered: without its target attribute
    const click = (href: string) => {
      const link = document.createElement('a');
      link.href = href;
      link.innerHTML = '<strong>link</strong>';
      wrapper.element.appendChild(link);
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      link.firstElementChild!.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(click('https://www.maelstrom-research.org/')).toBe(true);
    expect(open).toHaveBeenCalledWith('https://www.maelstrom-research.org/', '_blank', 'noopener');

    open.mockClear();
    expect(click(`${window.location.origin}/admin/`)).toBe(false);
    expect(click('mailto:info@example.org')).toBe(false);
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('renders read-only without inputs to edit', async () => {
    const wrapper = mountForm({ modelValue: { website: 'x', _name: { en: 'Net' } }, readonly: true });
    await flushPromises();
    const editable = wrapper.findAll('input, textarea').filter((i) => !(i.element as HTMLInputElement).disabled && !(i.element as HTMLInputElement).readOnly);
    expect(editable.length).toBe(0);
  });
});
