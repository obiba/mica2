import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { Quasar } from 'quasar';
import { createI18n } from 'vue-i18n';
import messages from 'src/i18n';
import type { EntityStateDto } from 'src/models/Mica';
import DocumentStatusButtons from './DocumentStatusButtons.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages });

function mountButtons(state: EntityStateDto) {
  return mount(DocumentStatusButtons, {
    props: { id: 'net1', state },
    global: { plugins: [Quasar, i18n] },
  });
}

function state(overrides: Partial<EntityStateDto> = {}): EntityStateDto {
  return {
    revisionsAhead: 0,
    revisionStatus: 'DRAFT',
    permissions: { view: true, edit: true, delete: true, publish: true },
    ...overrides,
  };
}

describe('DocumentStatusButtons', () => {
  it('shows the status menu only for a draft that can be edited', () => {
    expect(mountButtons(state()).text()).toContain('Draft');
    expect(mountButtons(state({ permissions: { edit: false } })).text()).toBe('');
  });

  it('offers publish for a document under review', async () => {
    const wrapper = mountButtons(state({ revisionStatus: 'UNDER_REVIEW' }));
    const publish = wrapper.findAll('button').find((b) => b.text().includes('Publish'));
    expect(publish).toBeDefined();
    await publish!.trigger('click');
    expect(wrapper.emitted('action')).toEqual([[{ type: 'publish' }]]);
  });

  it('offers unpublish for a published document and delete for a deleted one', async () => {
    const published = mountButtons(state({ publishedTag: 'v1' }));
    const unpublish = published.findAll('button').find((b) => b.text().includes('Unpublish'));
    await unpublish!.trigger('click');
    expect(published.emitted('action')).toEqual([[{ type: 'unpublish' }]]);

    const deleted = mountButtons(state({ revisionStatus: 'DELETED' }));
    expect(deleted.findAll('button').some((b) => b.text().includes('Remove'))).toBe(true);
    // the delete is confirmed first: nothing emitted on click
    await deleted.findAll('button').find((b) => b.text().includes('Remove'))!.trigger('click');
    expect(deleted.emitted('action')).toBeUndefined();
  });

  it('labels the status menu entries as moves, and its button with the current status', () => {
    // the menu renders its entries with its label, without opening it
    const QBtnDropdown = defineComponent({
      props: { label: { type: String, default: '' } },
      setup: (props, { slots }) => () => h('div', [h('span', { class: 'menu-label' }, props.label), slots.default?.()]),
    });
    const wrapper = mount(DocumentStatusButtons, {
      props: { id: 'net1', state: state({ revisionStatus: 'UNDER_REVIEW' }) },
      global: { plugins: [Quasar, i18n], stubs: { QBtnDropdown } },
    });
    expect(wrapper.find('.menu-label').text()).toBe('Under review');
    // the main section only: the avatar section holds the icon name
    const entries = wrapper.findAll('.q-item .q-item__section--main').map((section) => section.text());
    expect(entries).toEqual(['Mark as Draft', 'Mark as Deleted']);
  });
});
