<template>
  <div>
    <div class="publication-bar" role="img" :aria-label="ariaLabel">
      <div
        v-for="segment in segments"
        :key="segment.key"
        class="publication-segment"
        :class="`publication-segment--${segment.key}`"
        :style="{ flexGrow: segment.value }"
        :title="t(segment.label)"
      ></div>
    </div>
    <div class="row q-gutter-x-md q-gutter-y-xs q-mt-xs">
      <div v-for="entry in legend" :key="entry.filter">
        <div class="row items-center no-wrap text-caption">
          <span class="publication-swatch" :class="`publication-swatch--${entry.swatch}`"></span>
          <router-link v-if="entry.to" :to="entry.to" class="legend-link" :title="t('config.statistics.view_list')">
            {{ t(`documents.filter.${entry.filter}`) }}
            <span class="text-weight-medium">{{ formatNumber(entry.value) }}</span>
          </router-link>
          <span v-else>
            {{ t(`documents.filter.${entry.filter}`) }}
            <span class="text-weight-medium">{{ formatNumber(entry.value) }}</span>
          </span>
        </div>
        <!-- a part of the published ones, under them: Published + Not published = total -->
        <div v-if="entry.sub" class="row items-center no-wrap text-caption q-pl-md">
          <span class="publication-swatch" :class="`publication-swatch--${entry.sub.swatch}`"></span>
          <router-link
            v-if="entry.sub.to"
            :to="entry.sub.to"
            class="legend-link"
            :title="t('config.statistics.view_list')"
          >
            {{ t('config.statistics.of_which_draft_ahead', { n: formatNumber(entry.sub.value) }) }}
          </router-link>
          <span v-else>{{ t('config.statistics.of_which_draft_ahead', { n: formatNumber(entry.sub.value) }) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { StateFilter } from 'src/composables/useDocumentState';
import { formatNumber } from 'src/utils/numbers';

/**
 * The share of the documents of a type that are published: up to date, published with a draft
 * ahead, or not published. The three parts of the bar partition the total. The legend gives the
 * counts of the documents list filters (published, of which with a draft ahead, not published),
 * so that each count equals the total of the list it links to.
 */
const props = defineProps<{
  total: number;
  published: number;
  /** published documents with revisions ahead */
  inEdition: number;
  /** the route of the documents list filtered by state, when the type has a list page */
  listRoute?: ((filter: StateFilter) => string | undefined) | undefined;
}>();

const { t } = useI18n();

const segments = computed(() => {
  const inEdition = Math.min(props.inEdition, props.published);
  const upToDate = props.published - inEdition;
  const notPublished = Math.max(0, props.total - props.published);
  return [
    { key: 'up-to-date', label: 'config.statistics.up_to_date', value: upToDate },
    { key: 'in-edition', label: 'documents.filter.IN_EDITION', value: inEdition },
    { key: 'not-published', label: 'documents.filter.NOT_PUBLISHED', value: notPublished },
  ];
});

/** the published documents include the ones with a draft ahead: their swatch has both colours, the draft ahead line is under them */
const legend = computed(() => {
  const inEdition = {
    filter: 'IN_EDITION' as StateFilter,
    swatch: 'in-edition',
    value: Math.min(props.inEdition, props.published),
    to: props.listRoute?.('IN_EDITION'),
  };
  const entries: { filter: StateFilter; swatch: string; value: number; sub?: typeof inEdition }[] = [
    { filter: 'PUBLISHED', swatch: 'published', value: props.published, sub: inEdition },
    { filter: 'NOT_PUBLISHED', swatch: 'not-published', value: Math.max(0, props.total - props.published) },
  ];
  return entries.map((entry) => ({ ...entry, to: props.listRoute?.(entry.filter) }));
});

const ariaLabel = computed(() =>
  legend.value
    .flatMap((entry) => (entry.sub ? [entry, entry.sub] : [entry]))
    .map((entry) => `${t(`documents.filter.${entry.filter}`)}: ${entry.value}`)
    .join(', '),
);
</script>

<style scoped lang="scss">
// one blue ramp: the darker the step, the more published; the track is the lightest step
$up-to-date: #0b63c9;
$in-edition: #7fb8f0;
$not-published: #dce9f7;

.publication-bar {
  display: flex;
  height: 10px;
  border-radius: 5px;
  overflow: hidden;
  gap: 2px; // the surface gap between the segments
  background: transparent;
}
.publication-segment {
  flex-basis: 0;
  min-width: 0;
  transition: flex-grow 0.3s ease;
}
.publication-segment--up-to-date {
  background: $up-to-date;
}
.publication-segment--in-edition {
  background: $in-edition;
}
.publication-segment--not-published {
  background: $not-published;
}
.publication-swatch--published {
  background: linear-gradient(90deg, $up-to-date 50%, $in-edition 50%);
}
.publication-swatch--in-edition {
  background: $in-edition;
}
.publication-swatch--not-published {
  background: $not-published;
}
.publication-swatch {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 6px;
  flex-shrink: 0;
}
.legend-link {
  color: inherit;
  text-decoration: none;
}
.legend-link:hover {
  color: $primary;
}
</style>
