<template>
  <div ref="root" class="population-tabs row no-wrap items-center">
    <q-resize-observer :debounce="50" @resize="measure" />
    <q-tabs
      :model-value="modelValue"
      @update:model-value="(id: string) => emit('select', id)"
      dense
      no-caps
      align="left"
      active-color="primary"
      indicator-color="primary"
      class="population-tabs__tabs"
    >
      <template v-for="(index, position) in shown" :key="populations[index]?.id ?? index">
        <div v-if="skipped(position).length > 0" class="population-tabs__gap self-center text-grey-6">
          <q-icon name="more_horiz" size="sm" />
          <q-tooltip>
            <div v-for="item in skipped(position)" :key="item.id ?? ''">{{ name(item) }}</div>
          </q-tooltip>
        </div>
        <q-tab :name="populations[index]?.id ?? ''" class="population-tabs__tab">
          <div class="text-left q-py-xs population-tabs__label">
            <div class="text-body2 ellipsis">
              <span class="text-hint population-tabs__number">{{ index + 1 }}.</span> {{ name(populations[index]) }}
            </div>
            <div class="text-caption text-hint ellipsis">{{ caption(populations[index]) }}</div>
          </div>
          <q-tooltip v-if="truncated[index]">{{ name(populations[index]) }}</q-tooltip>
        </q-tab>
      </template>
    </q-tabs>
    <q-btn-dropdown
      v-if="shown.length < populations.length"
      flat
      dense
      no-caps
      color="primary"
      :label="t('study.more_populations', { count: populations.length - shown.length })"
      class="population-tabs__more"
    >
      <q-list dense>
        <q-item
          v-for="(item, index) in populations"
          :key="item.id ?? ''"
          clickable
          v-close-popup
          :active="item.id === modelValue"
          @click="emit('select', item.id ?? '')"
        >
          <q-item-section side>
            <q-icon name="check" size="xs" :class="{ invisible: item.id !== modelValue }" />
          </q-item-section>
          <!-- the position, apart from the name: the hidden populations are not seen in order -->
          <q-item-section side class="text-caption text-hint population-tabs__position">{{ index + 1 }}.</q-item-section>
          <q-item-section>{{ name(item) }}</q-item-section>
          <q-item-section side class="text-caption">{{ t('study.id_label', { id: item.id ?? '' }) }}</q-item-section>
        </q-item>
      </q-list>
    </q-btn-dropdown>

    <!-- every tab and control at its natural width, out of sight, to know what fits -->
    <div ref="ruler" class="population-tabs__ruler row no-wrap items-center" aria-hidden="true" inert>
      <!-- the widths change with the names, the language or a font loaded late -->
      <q-resize-observer :debounce="50" @resize="measure" />
      <q-tabs dense no-caps class="population-tabs__tabs">
        <div class="population-tabs__gap"><q-icon name="more_horiz" size="sm" /></div>
        <!-- as the tabs shown: the same number, name and caption -->
        <q-tab
          v-for="(item, index) in populations"
          :key="item.id ?? ''"
          :name="`ruler-${item.id}`"
          class="population-tabs__tab"
        >
          <div class="text-left q-py-xs population-tabs__label">
            <div class="text-body2 ellipsis">
              <span class="text-hint population-tabs__number">{{ index + 1 }}.</span> {{ name(item) }}
            </div>
            <div class="text-caption text-hint ellipsis">{{ caption(item) }}</div>
          </div>
        </q-tab>
      </q-tabs>
      <q-btn-dropdown
        flat
        dense
        no-caps
        :label="t('study.more_populations', { count: populations.length })"
        class="population-tabs__more"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PopulationDto } from 'src/models/Mica';
import { localized } from 'src/utils/persons';
import { fitTabs, type TabsLayout } from 'src/utils/studies';

interface Props {
  /** the populations, in order */
  populations: PopulationDto[];
  /** the id of the population shown */
  modelValue?: string | undefined;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  /** a population is picked, from a tab or from the More menu */
  select: [populationId: string];
}>();
const { t, locale } = useI18n();

/** the left margin of the More button, in pixels, as in the style */
const MORE_MARGIN = 8;

function name(item: PopulationDto | undefined): string {
  return item ? localized(item.name, locale.value) || (item.id ?? '') : '';
}

function caption(item: PopulationDto | undefined): string {
  const id = t('study.id_label', { id: item?.id ?? '' });
  return `${id} · ${t('study.dce_count', item?.dataCollectionEvents?.length ?? 0)}`;
}

const root = useTemplateRef<HTMLElement>('root');
const ruler = useTemplateRef<HTMLElement>('ruler');
const layout = ref<TabsLayout>({ tabs: [], available: 0, more: 0, gap: 0 });
/** by index, the tabs whose name or caption is cut */
const truncated = ref<boolean[]>([]);

const selected = computed(() => props.populations.findIndex((item) => item.id === props.modelValue));
const shown = computed(() => {
  // until measured, every tab
  if (layout.value.tabs.length !== props.populations.length) return props.populations.map((_, index) => index);
  return fitTabs(layout.value, selected.value);
});

/** the populations left out before the tab at this position, in More */
function skipped(position: number): PopulationDto[] {
  if (position === 0) return [];
  return props.populations.slice((shown.value[position - 1] ?? 0) + 1, shown.value[position] ?? 0);
}

const width = (element: Element | null | undefined) => Math.ceil(element?.getBoundingClientRect().width ?? 0);

function measure() {
  const element = ruler.value;
  // not laid out (hidden): measured when it shows, through the resize observer
  if (!root.value || !element || root.value.getBoundingClientRect().width === 0) return;
  const tabs = Array.from(element.querySelectorAll('.population-tabs__tab'));
  truncated.value = tabs.map((tab) =>
    Array.from(tab.querySelectorAll('.ellipsis')).some((label) => label.scrollWidth > label.clientWidth),
  );
  layout.value = {
    tabs: tabs.map(width),
    // a pixel of slack for the rounding of the widths
    available: Math.floor(root.value.getBoundingClientRect().width) - 1,
    more: width(element.querySelector('.population-tabs__more')) + MORE_MARGIN,
    gap: width(element.querySelector('.population-tabs__gap')),
  };
}

onMounted(measure);
// a move keeps the ruler's width: the widths are measured again, in the new order
watch(
  () => props.populations.map((item) => item.id).join(),
  () => nextTick(measure),
);
</script>

<style scoped>
.population-tabs {
  position: relative;
  min-width: 0;
  overflow: hidden;
}
.population-tabs__tabs {
  min-width: 0;
}
/* the tabs keep their width: the ones that fit are chosen, not squeezed */
.population-tabs :deep(.population-tabs__tab) {
  flex-shrink: 0;
}
.population-tabs__label {
  max-width: 240px;
}
.population-tabs__gap {
  padding: 0 8px;
  cursor: default;
  user-select: none;
}
/* the position in a tab, in the grey of the caption: not read as part of the name */
.population-tabs__number {
  font-variant-numeric: tabular-nums;
}
.population-tabs__position {
  min-width: 2em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.population-tabs__more {
  flex-shrink: 0;
  margin-left: 8px;
}
.population-tabs__ruler {
  position: absolute;
  top: 0;
  left: 0;
  width: max-content;
  visibility: hidden;
  pointer-events: none;
}
</style>
