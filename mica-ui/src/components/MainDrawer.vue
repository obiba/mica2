<template>
  <div class="column no-wrap" style="min-height: 100%">
    <div v-if="authStore.isAuthenticated" class="q-mt-none q-mb-none q-pa-md">
      <span class="text-bold text-grey-6">{{ username }}</span>
    </div>
    <q-list>
      <q-item clickable :href="profileUrl" target="_blank" v-if="authStore.isAuthenticated">
        <q-item-section avatar>
          <q-icon name="person" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('my_profile') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item clickable @click="onSignout" v-if="authStore.isAuthenticated">
        <q-item-section avatar>
          <q-icon name="logout" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('auth.signout') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-separator v-if="authStore.isAuthenticated" />
      <q-item to="/" exact>
        <q-item-section avatar>
          <q-icon name="dashboard" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('dashboard.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="isEnabled('network')" to="/networks">
        <q-item-section avatar>
          <q-icon :name="entityConfig('network').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('networks.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item class="bg-grey-3">
        <q-item-section>
          <q-item-label>{{ t('individual.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item to="/individual-studies">
        <q-item-section avatar class="q-ml-md">
          <q-icon :name="entityConfig('individual-study').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('individual.studies.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="isEnabled('collected-dataset')" :to="`/collected-datasets`">
        <q-item-section avatar class="q-ml-md">
          <q-icon :name="entityConfig('collected-dataset').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('individual.datasets.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item class="bg-grey-3">
        <q-item-section>
          <q-item-label>{{ t('harmonization.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item to="/harmonization-studies">
        <q-item-section avatar class="q-ml-md">
          <q-icon :name="entityConfig('harmonization-study').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('harmonization.studies.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="isEnabled('harmonized-dataset')" :to="`/harmonized-datasets`">
        <q-item-section avatar class="q-ml-md">
          <q-icon :name="entityConfig('harmonized-dataset').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('harmonization.datasets.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="isEnabled('project')" :to="`/projects`">
        <q-item-section avatar>
          <q-icon :name="entityConfig('project').icon" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('research_projects.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item :to="`/files`">
        <q-item-section avatar>
          <q-icon name="folder" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('files.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="authStore.isAdministrator" :to="`/persons`">
        <q-item-section avatar>
          <q-icon name="people" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('persons.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item v-if="authStore.isAdministrator" :to="`/settings`">
        <q-item-section avatar>
          <q-icon name="settings" />
        </q-item-section>
        <q-item-section>
          <q-item-label>{{ t('settings.title') }}</q-item-label>
        </q-item-section>
      </q-item>
      <q-item-label header>{{ t('other_links') }}</q-item-label>
      <EssentialLink v-for="link in essentialLinks" :key="link.title" v-bind="link" />
    </q-list>
    <!-- at the bottom of the drawer when there is room, below the last link when there is not -->
    <q-space />
    <q-item class="text-caption">
      <div>
        {{ t('main.powered_by') }}
        <a class="text-weight-bold" href="https://www.obiba.org/pages/products/mica2" target="_blank">OBiBa Mica</a>
        <span class="q-ml-xs" style="font-size: smaller">{{ authStore.version }}</span>
      </div>
    </q-item>
  </div>
</template>

<script setup lang="ts">
import { toPortalUrl } from 'src/boot/api';
import EssentialLink from 'components/EssentialLink.vue';
import type { EssentialLinkProps } from 'components/EssentialLink.vue';
import type { DocumentType } from 'src/composables/useDocumentTarget';
import { entityConfig } from 'src/utils/entityConfigs';

const { t, locale } = useI18n({ useScope: 'global' });
const authStore = useAuthStore();
const systemStore = useSystemStore();

/** a menu is shown only when its section is enabled in the Mica configuration */
function isEnabled(type: DocumentType) {
  return entityConfig(type).isEnabled(systemStore.configuration);
}

const username = computed(() => authStore.session?.username || '?');

const essentialLinks: EssentialLinkProps[] = [
  {
    title: t('docs'),
    caption: t('documentation_cookbook'),
    icon: 'school',
    link: 'https://micadoc.obiba.org',
  },
  {
    title: t('source_code'),
    caption: 'github.com/obiba/mica2',
    icon: 'code',
    link: 'https://github.com/obiba/mica2',
  },
];

// the profile page of the portal, in a new tab not to leave the admin, in the admin language
const profileUrl = computed(() => toPortalUrl(`/profile?language=${locale.value}`));

function onSignout() {
  window.location.href = '../signout';
}
</script>
