<template>
  <div>
    <q-toolbar class="bg-grey-3">
      <q-breadcrumbs>
        <q-breadcrumbs-el icon="home" />
      </q-breadcrumbs>
    </q-toolbar>
    <q-page padding>
      <div class="row items-start">
        <div class="col">
          <div class="text-h5 q-mb-sm">{{ t('dashboard.title') }}</div>
          <div class="text-grey-8 q-mb-lg">
            {{ t('dashboard.info') }}
            <template v-if="authStore.session">
              {{ t('dashboard.signed_in_as') }}
              <span class="text-weight-bold">{{ authStore.session.username }}</span
              ><template v-if="role"> ({{ role }})</template>.
            </template>
          </div>
        </div>
        <div v-if="!failed" class="col-auto text-right">
          <q-btn
            color="primary"
            icon="refresh"
            :label="t('config.statistics.refresh')"
            size="sm"
            :loading="loading"
            @click="load"
          />
          <div v-if="refreshedAt" class="text-hint q-mt-xs">
            {{ t('config.statistics.refreshed_at', { time: refreshedAt.toLocaleTimeString() }) }}
          </div>
        </div>
      </div>

      <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md">
        <template v-slot:avatar>
          <q-icon name="error" />
        </template>
        {{ t('config.statistics.load_failed') }}
        <template v-slot:action>
          <q-btn flat :label="t('config.statistics.refresh')" :loading="loading" @click="load" />
        </template>
      </q-banner>

      <div v-if="loading && !metrics" class="row q-col-gutter-md">
        <template v-for="row in DASHBOARD_ROWS" :key="row.join()">
          <div v-for="type in row" :key="type" class="col-12 col-md-6">
            <q-card flat bordered>
              <q-card-section>
                <q-skeleton type="text" width="40%" />
                <q-skeleton type="rect" height="48px" width="30%" class="q-mt-md" />
                <q-skeleton type="rect" height="10px" class="q-mt-md" />
                <q-skeleton type="text" class="q-mt-md" />
              </q-card-section>
            </q-card>
          </div>
          <div v-if="row.length === 1" class="gt-sm col-md-6" />
        </template>
      </div>
      <div v-else-if="!failed && metrics && rows.length === 0" class="text-hint q-mb-lg">
        {{ t('config.statistics.none') }}
      </div>
      <div v-else class="row q-col-gutter-md">
        <template v-for="row in rows" :key="row.map((m) => m.type).join()">
          <div v-for="typeMetrics in row" :key="typeMetrics.type" class="col-12 col-md-6">
            <metrics-type-card :metrics="typeMetrics" dashboard />
          </div>
          <!-- a lone card keeps its row: each study type stays next to its datasets -->
          <div v-if="row.length === 1" class="gt-sm col-md-6" />
        </template>
      </div>
    </q-page>
  </div>
</template>

<script setup lang="ts">
import MetricsTypeCard from 'src/components/settings/statistics/MetricsTypeCard.vue';
import { useContentMetrics, type MetricsType, type TypeMetrics } from 'src/composables/useContentMetrics';

/** networks first, then each study type next to its datasets */
const DASHBOARD_ROWS: MetricsType[][] = [
  ['Network'],
  ['Study', 'StudyDataset'],
  ['HarmonizationStudy', 'HarmonizationDataset'],
];

/** the Mica roles of a session, from the most to the least privileged */
const ROLES: Record<string, string> = {
  'mica-administrator': 'administrator',
  'mica-reviewer': 'reviewer',
  'mica-editor': 'editor',
  'mica-data-access-officer': 'data_access_officer',
  'mica-user': 'user',
};

const { t } = useI18n();
const authStore = useAuthStore();
const { loading, failed, metrics, refreshedAt, load } = useContentMetrics();

/** the label of the most privileged role of the signed-in user, if any */
const role = computed(() => {
  const roles = authStore.session?.roles ?? [];
  const key = Object.keys(ROLES).find((name) => roles.includes(name));
  return key ? t(`dashboard.roles.${ROLES[key]}`) : undefined;
});

/** the metrics of the dashboard types, by row: the types disabled in the config are not served, empty rows dropped */
const rows = computed(() =>
  DASHBOARD_ROWS.map((row) =>
    row
      .map((type) => metrics.value?.types.find((m) => m.type === type))
      .filter((m): m is TypeMetrics => m !== undefined),
  ).filter((row) => row.length > 0),
);

onMounted(load);
</script>
