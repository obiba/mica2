<template>
  <div>
    <!-- the logo of a revision may have been replaced since: its file is gone, no logo then -->
    <div v-if="logo && logo.id !== missingLogo" class="q-mb-lg">
      <q-img
        :src="downloadUrl(logo, target.path)"
        style="max-width: 200px"
        fit="contain"
        @error="missingLogo = logo.id"
      />
    </div>
    <div>
      <entity-json-form :model-value="model" :form-path="target.formPath" readonly />
    </div>
  </div>
</template>

<script setup lang="ts">
import EntityJsonForm from 'src/components/forms/EntityJsonForm.vue';
import type { DocumentTarget } from 'src/composables/useDocumentTarget';
import { useDocumentModel } from 'src/composables/useDocumentModel';
import { useTempFiles } from 'src/composables/useTempFiles';
import type { DocumentDto } from 'src/stores/documents';

interface Props {
  target: DocumentTarget;
  document: DocumentDto;
}

const props = defineProps<Props>();
const { toModel } = useDocumentModel(() => props.target.type);
const { downloadUrl } = useTempFiles();

const logo = computed(() => (props.target.withLogo && 'logo' in props.document ? props.document.logo : undefined));
/** the id of a logo whose file could not be loaded */
const missingLogo = ref<string>();
const model = computed(() => toModel(props.document));
</script>
