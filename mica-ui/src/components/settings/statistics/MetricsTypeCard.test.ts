import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { Quasar } from 'quasar';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from 'src/boot/i18n';
import type { TypeMetrics } from 'src/composables/useContentMetrics';
import { useAuthStore } from 'src/stores/auth';
import IndexHealthChip from './IndexHealthChip.vue';
import MetricsTypeCard from './MetricsTypeCard.vue';

vi.mock('src/boot/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  toPortalUrl: (path: string) => `../mica${path}`,
}));

const STUDY: TypeMetrics = {
  type: 'Study',
  counts: {
    total: 212,
    published: 198,
    in_edition: 6,
    under_review: 1,
    to_delete: 0,
    indexed: 196,
    variables: 412005,
    totalWithVariable: 150,
    totalFiles: 9,
    publishedFiles: 6,
  },
  notIndexed: 2,
};

const NETWORK: TypeMetrics = {
  type: 'Network',
  counts: { total: 31, published: 29, in_edition: 0, under_review: 0, to_delete: 0, indexed: 29 },
  notIndexed: 0,
};

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }],
  });
}

function mountCard(metrics: TypeMetrics, dashboard = false, router = makeRouter()) {
  return mount(MetricsTypeCard, {
    props: { metrics, dashboard },
    global: { plugins: [Quasar, i18n, router] },
  });
}

function signIn(role: string) {
  useAuthStore().session = { username: 'someone', roles: [role] };
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('MetricsTypeCard', () => {
  it('shows the total of the documents, linked to their list', () => {
    const hero = mountCard(STUDY).find('a.hero-number');
    expect(hero.text()).toBe('212');
    expect(hero.attributes('href')).toBe('/individual-studies');
  });

  it('links each count of the legend to the list filter of the same label and total', () => {
    const links = mountCard(STUDY).findAll('a.legend-link');
    expect(links.map((link) => link.text())).toEqual([
      'Published 198',
      'of which 6 with a draft ahead',
      'Not published 14',
    ]);
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '/individual-studies?status=PUBLISHED',
      '/individual-studies?status=IN_EDITION',
      '/individual-studies?status=NOT_PUBLISHED',
    ]);
  });

  it('opens the lists under review and to delete from their chips', async () => {
    const router = makeRouter();
    const wrapper = mountCard(STUDY, false, router);
    const chips = wrapper.findAll('.q-chip').filter((chip) => !chip.text().includes('not indexed'));
    expect(chips).toHaveLength(2);
    expect(chips[0]!.text()).toContain('Under review');
    expect(chips[0]!.text()).toContain('1');
    expect(chips[1]!.text()).toContain('To delete');
    await chips[0]!.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/individual-studies?status=UNDER_REVIEW');
  });

  it('opens the variable counts in the portal, in a new tab', () => {
    const links = mountCard(STUDY).findAll('.stat-tile a');
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '../mica/search#lists?type=variables&query=study(in(Mica_study.className,Study))&display=list',
      '../mica/search#lists?type=studies&query=variable(in(Mica_variable.variableType,(Collected))),study(in(Mica_study.className,Study))&display=list',
    ]);
    links.forEach((link) => {
      expect(link.attributes('target')).toBe('_blank');
      expect(link.attributes('rel')).toBe('noopener');
    });
    expect(mountCard(STUDY).text()).toContain('Published variables');
  });

  it('shows the files and the index health on the statistics settings page', async () => {
    const wrapper = mountCard(STUDY);
    expect(wrapper.text()).toContain('Files');
    const chip = wrapper.findComponent(IndexHealthChip);
    expect(chip.props('count')).toBe(2);
    await chip.find('.q-chip').trigger('click');
    expect(wrapper.emitted('index')).toEqual([['Study']]);
  });

  it('hides the files on the dashboard', () => {
    signIn('mica-administrator');
    const wrapper = mountCard(STUDY, true);
    expect(wrapper.text()).not.toContain('Files');
    expect(wrapper.findAll('.stat-tile')).toHaveLength(2);
  });

  it('shows the documents missing from the search index to an administrator on the dashboard, linked to the statistics page', async () => {
    signIn('mica-administrator');
    const router = makeRouter();
    const wrapper = mountCard(STUDY, true, router);
    const chip = wrapper.findComponent(IndexHealthChip);
    expect(chip.props('count')).toBe(2);
    await chip.find('.q-chip').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/settings/statistics');
    expect(wrapper.emitted('index')).toBeUndefined();
  });

  it('shows no index health on the dashboard when the index is complete or the user is not an administrator', () => {
    signIn('mica-administrator');
    expect(mountCard(NETWORK, true).findComponent(IndexHealthChip).exists()).toBe(false);
    signIn('mica-reviewer');
    expect(mountCard(STUDY, true).findComponent(IndexHealthChip).exists()).toBe(false);
  });

  it('shows no separator on the dashboard when there is no tile', () => {
    const network = { ...NETWORK, counts: { ...NETWORK.counts, totalFiles: 3, publishedFiles: 2 } };
    expect(mountCard(network, true).find('.q-separator').exists()).toBe(false);
    expect(mountCard(network).find('.q-separator').exists()).toBe(true);
  });
});
