import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { QBtn, QInput, Quasar } from 'quasar';
import { i18n } from 'src/boot/i18n';
import MoveToPosition from './MoveToPosition.vue';

/** the popup with its content always rendered, in place */
function mountMove(props: { position?: number; count?: number; disable?: boolean } = {}) {
  return mount(MoveToPosition, {
    props: { position: 2, count: 5, ...props },
    global: {
      plugins: [Quasar, i18n],
      stubs: { QMenu: { template: '<div class="menu"><slot /></div>' } },
    },
  });
}

/** the button that opens the popup, Cancel and Move */
function buttons(wrapper: ReturnType<typeof mountMove>) {
  const [open, cancel, move] = wrapper.findAllComponents(QBtn);
  if (!open || !cancel || !move) throw new Error('the buttons are not rendered');
  return { open, cancel, move };
}

async function type(wrapper: ReturnType<typeof mountMove>, value: string) {
  await wrapper.findComponent(QInput).find('input').setValue(value);
}

describe('MoveToPosition', () => {
  it('starts with the current position, Move disabled', async () => {
    const wrapper = mountMove();
    expect(buttons(wrapper).open.props('label')).toBe('2.');
    // read as what it does, not as a bare number
    expect(buttons(wrapper).open.attributes('aria-label')).toBe('Position 2, move to another position');
    expect(wrapper.find('.menu .text-caption').text()).toBe('Move to position (1 – 5)');
    await buttons(wrapper).open.trigger('click');
    expect(wrapper.findComponent(QInput).props('modelValue')).toBe('2');
    expect(buttons(wrapper).move.props('disable')).toBe(true);
  });

  it('emits the position typed', async () => {
    const wrapper = mountMove();
    await type(wrapper, '5');
    expect(buttons(wrapper).move.props('disable')).toBe(false);
    await buttons(wrapper).move.trigger('click');
    expect(wrapper.emitted('move')).toEqual([[5]]);
  });

  it('applies with Enter', async () => {
    const wrapper = mountMove();
    await type(wrapper, '1');
    await wrapper.findComponent(QInput).find('input').trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('move')).toEqual([[1]]);
  });

  it('takes only digits from the keyboard', () => {
    const field = mountMove().findComponent(QInput).find('input');
    expect(field.attributes('type')).toBe('number');
    const typed = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
      field.element.dispatchEvent(event);
      return !event.defaultPrevented;
    };
    expect(['a', 'e', '-', '+', '.', ' '].filter(typed)).toEqual([]);
    expect(['3', 'Backspace', 'ArrowUp', 'Tab'].every(typed)).toBe(true);
  });

  it.each(['0', '6', '2.5', '1e1', '-1'])('refuses %s', async (value) => {
    const wrapper = mountMove();
    await type(wrapper, value);
    expect(buttons(wrapper).move.props('disable')).toBe(true);
    expect(wrapper.findComponent(QInput).props('errorMessage')).toBe('Enter a whole number from 1 to 5');
    await wrapper.findComponent(QInput).find('input').trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('move')).toBeUndefined();
  });

  it('shows no error while empty, Move disabled', async () => {
    const wrapper = mountMove();
    await type(wrapper, '');
    expect(wrapper.findComponent(QInput).props('error')).toBe(false);
    expect(buttons(wrapper).move.props('disable')).toBe(true);
  });

  it('cannot be opened alone in its list or while disabled', () => {
    expect(buttons(mountMove({ position: 1, count: 1 })).open.props('disable')).toBe(true);
    expect(buttons(mountMove({ disable: true })).open.props('disable')).toBe(true);
  });

  it('does not move while disabled', async () => {
    const wrapper = mountMove();
    await type(wrapper, '4');
    await wrapper.setProps({ disable: true });
    await wrapper.findComponent(QInput).find('input').trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('move')).toBeUndefined();
  });

  it('keeps its clicks and keys from the row it is in', async () => {
    const wrapper = mountMove();
    let reached = 0;
    wrapper.element.parentElement?.addEventListener('click', () => reached++);
    wrapper.element.parentElement?.addEventListener('keyup', () => reached++);
    await buttons(wrapper).open.trigger('click');
    await buttons(wrapper).open.trigger('keyup', { key: 'Enter' });
    expect(reached).toBe(0);
  });
});
