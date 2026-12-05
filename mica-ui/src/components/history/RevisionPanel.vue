<template>
  <q-card flat bordered class="bg-grey-2">
    <q-card-section class="q-py-sm bg-white">
      <div class="text-subtitle1">
        {{ t('history.revision') }} {{ commit.commitId.substring(0, 8) }} · {{ getDateLabel(commit.date) }}
        ({{ commit.author }})
      </div>
      <!-- the parts of the revision: navigation, so on the left under the title -->
      <div v-if="$slots.parts" class="row q-gutter-sm q-mt-none q-mb-xs">
        <slot name="parts" />
      </div>
    </q-card-section>
    <q-separator />
    <q-card-section>
      <q-spinner-dots v-if="loading" color="primary" size="2em" />
      <slot v-else />
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import type { GitCommitInfoDto } from 'src/models/Mica';
import { getDateLabel } from 'src/utils/dates';

interface Props {
  commit: GitCommitInfoDto;
  loading?: boolean;
}

defineProps<Props>();
const { t } = useI18n();
</script>
