<template>
  <q-card flat bordered :class="['metrics-card full-height', color]">
    <q-card-section class="q-pb-none">
      <!-- the index health chip goes below the title when the line is too short for both -->
      <div class="row items-center">
        <div class="row items-center no-wrap">
          <q-icon :name="icon" size="sm" color="grey-7" class="q-mr-sm" />
          <div class="text-subtitle1 text-weight-medium">
            <router-link v-if="allRoute" :to="allRoute" class="title-link">{{ title }}</router-link>
            <span v-else>{{ title }}</span>
          </div>
        </div>
        <q-space />
        <index-health-chip v-if="showIndexHealth" :count="metrics.notIndexed ?? 0" @click="onIndexHealth" />
      </div>
    </q-card-section>
    <q-card-section>
      <div class="row items-baseline no-wrap">
        <router-link v-if="allRoute" :to="allRoute" class="hero-number" :title="t('config.statistics.view_list')">
          {{ formatNumber(total) }}
        </router-link>
        <span v-else class="hero-number">{{ formatNumber(total) }}</span>
        <div class="q-ml-sm text-caption text-uppercase text-grey-7">{{ t('config.statistics.documents') }}</div>
      </div>
      <publication-bar
        :total="total"
        :published="published"
        :in-edition="counts.in_edition ?? 0"
        :list-route="listRoute"
        class="q-mt-sm"
      />
      <div class="row q-gutter-xs q-mt-sm">
        <q-chip
          v-for="chip in statusChips"
          :key="chip.key"
          dense
          outline
          square
          :color="chip.value > 0 ? 'grey-9' : 'grey-6'"
          :icon="chip.icon"
          :clickable="chip.to !== undefined"
          @click="chip.to && router.push(chip.to)"
        >
          {{ t(chip.label) }}
          <span class="text-weight-medium q-ml-xs">{{ formatNumber(chip.value) }}</span>
        </q-chip>
      </div>
      <q-separator v-if="showFiles || showVariables" class="q-my-sm" />
      <div v-if="showFiles || showVariables" class="row q-col-gutter-md">
        <stat-tile
          v-if="showFiles"
          :label="t('config.statistics.files')"
          :value="counts.publishedFiles ?? 0"
          :secondary="counts.totalFiles ?? 0"
          class="col"
        />
        <stat-tile
          v-if="'variables' in counts"
          :label="t('config.statistics.published_variables')"
          :value="counts.variables ?? 0"
          :href="portalSearchUrl(metrics.type, 'variables')"
          class="col"
        />
        <stat-tile
          v-if="'totalWithVariable' in counts"
          :label="t('config.statistics.studies_with_variables')"
          :value="counts.totalWithVariable ?? 0"
          :href="portalSearchUrl(metrics.type, 'totalWithVariable')"
          class="col"
        />
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import IndexHealthChip from 'src/components/settings/statistics/IndexHealthChip.vue';
import PublicationBar from 'src/components/settings/statistics/PublicationBar.vue';
import StatTile from 'src/components/settings/statistics/StatTile.vue';
import {
  DOCUMENT_METRICS_TYPES,
  documentsListRoute,
  portalSearchUrl,
  type MetricsType,
  type TypeMetrics,
} from 'src/composables/useContentMetrics';
import type { StateFilter } from 'src/composables/useDocumentState';
import { entityConfig } from 'src/utils/entityConfigs';
import { formatNumber } from 'src/utils/numbers';

/** the metrics of a document type: publication share, revision statuses, files, variables, index health */
const props = defineProps<{
  metrics: TypeMetrics;
  /**
   * on the dashboard: no files tile; the index health chip only for an administrator, only when published documents
   * are missing from the search index, and it opens the statistics settings page, where they can be indexed
   */
  dashboard?: boolean;
}>();

const emit = defineEmits<{
  /** the index health chip was clicked: open the indexing dialog of the type */
  (e: 'index', type: MetricsType): void;
}>();

const { t } = useI18n();
const router = useRouter();
const authStore = useAuthStore();

/** light background by entity: networks blue, studies green, datasets yellow */
const COLORS: Partial<Record<MetricsType, string>> = {
  Network: 'bg-grey-3',
  Study: 'bg-grey-2',
  HarmonizationStudy: 'bg-grey-2',
  StudyDataset: 'bg-grey-1',
  HarmonizationDataset: 'bg-grey-1',
};

const counts = computed(() => props.metrics.counts);
const total = computed(() => counts.value.total ?? 0);
const published = computed(() => counts.value.published ?? 0);
const color = computed(() => COLORS[props.metrics.type]);
const icon = computed(() => {
  const type = DOCUMENT_METRICS_TYPES[props.metrics.type];
  return type ? entityConfig(type).icon : 'folder';
});
const title = computed(() => t(`config.statistics.types.${props.metrics.type}`));

const listRoute = (filter: StateFilter) => documentsListRoute(props.metrics.type, filter);
const allRoute = computed(() => documentsListRoute(props.metrics.type));

const showFiles = computed(() => !props.dashboard && 'totalFiles' in counts.value);
const showVariables = computed(() => 'variables' in counts.value || 'totalWithVariable' in counts.value);

const showIndexHealth = computed(() => {
  const notIndexed = props.metrics.notIndexed;
  if (notIndexed === undefined) return false;
  return !props.dashboard || (notIndexed > 0 && authStore.isAdministrator === true);
});

function onIndexHealth() {
  if (props.dashboard) void router.push('/settings/statistics');
  else emit('index', props.metrics.type);
}

const statusChips = computed(() => [
  {
    key: 'under_review',
    label: 'config.statistics.under_review',
    icon: 'rate_review',
    value: counts.value.under_review ?? 0,
    to: listRoute('UNDER_REVIEW'),
  },
  {
    key: 'to_delete',
    label: 'config.statistics.to_delete',
    icon: 'delete_outline',
    value: counts.value.to_delete ?? 0,
    to: listRoute('TO_DELETE'),
  },
]);
</script>

<style scoped lang="scss">
.hero-number {
  font-size: 2.5rem;
  line-height: 1;
  font-weight: 600;
  color: $grey-10;
  text-decoration: none;
}
a.hero-number:hover {
  color: $primary;
}
.title-link {
  color: inherit;
  text-decoration: none;
}
.title-link:hover {
  color: $primary;
}
</style>
