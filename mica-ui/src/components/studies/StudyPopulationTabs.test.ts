import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { Quasar } from 'quasar';
import { i18n } from 'src/boot/i18n';
import type { PopulationDto } from 'src/models/Mica';
import StudyPopulationTabs from './StudyPopulationTabs.vue';

const populations = ['p1', 'p2', 'p3', 'p4', 'p5'].map(
  (id) => ({ id, name: [{ lang: 'en', value: `Population ${id}` }], dataCollectionEvents: [] }) as unknown as PopulationDto,
);

/**
 * the widths of a row: tabs of 100px (or as tabWidth gives by population id), a More button of 52px
 * (60px with its margin), a gap of 20px
 */
function layOut(row: number, tabWidth: (id: string) => number = () => 100) {
  const widths: Record<string, number> = {
    'population-tabs': row,
    'population-tabs__more': 52,
    'population-tabs__gap': 20,
  };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('population-tabs__tab')) {
      const id = tabId(this);
      return { width: tabWidth(id) } as DOMRect;
    }
    const name = Object.keys(widths).find((key) => this.classList.contains(key));
    return { width: name ? widths[name] : 0 } as DOMRect;
  });
}

async function mountTabs(modelValue: string, items = populations) {
  const wrapper = mount(StudyPopulationTabs, {
    props: { populations: items, modelValue },
    global: { plugins: [Quasar, i18n] },
  });
  await nextTick();
  return wrapper;
}

/** the visible row: the tabs by id and the gaps */
function row(wrapper: Awaited<ReturnType<typeof mountTabs>>) {
  return wrapper
    .findAll('.population-tabs > .population-tabs__tabs .population-tabs__tab, .population-tabs > .population-tabs__tabs .population-tabs__gap')
    .map((item) => (item.classes('population-tabs__gap') ? '…' : tabId(item.element)));
}

/** the population id of a tab, from its caption `ID p1 · no events` */
function tabId(tab: Element): string {
  return /^ID (\S+)/.exec(tab.querySelector('.text-caption')?.textContent?.trim() ?? '')?.[1] ?? '';
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('StudyPopulationTabs', () => {
  it('shows every tab when they fit, without More', async () => {
    layOut(600);
    const wrapper = await mountTabs('p5');
    expect(row(wrapper)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(wrapper.find('.population-tabs > .population-tabs__more').exists()).toBe(false);
  });

  it('shows the tabs that fit, then the selected one after a gap, the others in More', async () => {
    layOut(300);
    const wrapper = await mountTabs('p5');
    // 299 - 60 = 239: p1, the gap and p5
    expect(row(wrapper)).toEqual(['p1', '…', 'p5']);
    expect(wrapper.find('.population-tabs > .population-tabs__more').text()).toContain('More (3)');
  });

  it('measures the tabs again when the populations are moved', async () => {
    // p1 is 200px, the others 50px: moved, the total width does not change
    layOut(300, (id) => (id === 'p1' ? 200 : 50));
    const wrapper = await mountTabs('p2');
    await wrapper.setProps({ populations: [...populations.slice(1), ...populations.slice(0, 1)] });
    await flushPromises();
    // 299 - 60 = 239: p2 to p5 fit, p1 does not
    expect(row(wrapper)).toEqual(['p2', 'p3', 'p4', 'p5']);
  });

  it('shows the position of each population apart from its name, its id labelled in the caption', async () => {
    layOut(600);
    const wrapper = await mountTabs('p1');
    const tabs = wrapper.findAll('.population-tabs > .population-tabs__tabs .population-tabs__tab');
    expect(tabs.map((tab) => tab.find('.population-tabs__number').text())).toEqual(['1.', '2.', '3.', '4.', '5.']);
    expect(tabs[1]?.find('.text-body2').text()).toBe('2. Population p2');
    expect(tabs[0]?.find('.text-caption').text()).toBe('ID p1 · no events');
  });

  it('shows every tab until the row is laid out', async () => {
    layOut(0);
    const wrapper = await mountTabs('p5');
    expect(row(wrapper)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });
});
