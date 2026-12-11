<template>
  <div>
    <div class="row no-wrap items-center">
      <study-population-tabs
        v-if="populations.length > 0"
        :populations="populations"
        :model-value="population?.id"
        class="col"
        @select="(id: string) => emit('select', id)"
      />
      <q-btn
        v-if="canEdit"
        color="primary"
        icon="add"
        size="sm"
        :label="$q.screen.gt.xs ? t('study.add_population') : undefined"
        :title="t('study.add_population')"
        class="q-ml-sm no-wrap"
        @click="openEditor({})"
        :disable="busy"
      />
    </div>
    <q-separator v-if="populations.length > 0"/>

    <div v-if="populations.length === 0" class="text-hint q-py-md">{{ t('study.no_populations') }}</div>

    <div v-if="population" class="q-pt-md">
      <div class="row items-center q-mb-sm moved-target" :class="{ moved: highlighted === `population:${population.id}` }">
        <div class="col">
          <div class="text-h6">
            <move-to-position
              v-if="canEdit"
              :position="populationIndex + 1"
              :count="populations.length"
              inherit
              :disable="busy"
              @move="(position: number) => movePopulationTo(position)"
            />
            <!-- read-only: grey, not read as part of the name (in edit mode, the blue button) -->
            <span v-else class="text-hint">{{ populationIndex + 1 }}.</span>
            {{ localized(population.name, locale) || population.id }}
          </div>
          <div class="text-caption text-hint" :class="{ 'population-id--under-button': canEdit }">
            {{ t('study.id_label', { id: population.id }) }}
          </div>
        </div>
        <div v-if="canEdit" class="text-no-wrap">
          <q-btn
            flat
            dense
            size="sm"
            icon="arrow_upward"
            :title="t('members.move_up')"
            :disable="busy || populationIndex === 0"
            @click="movePopulation(-1)"
          />
          <q-btn
            flat
            dense
            size="sm"
            icon="arrow_downward"
            :title="t('members.move_down')"
            :disable="busy || populationIndex === populations.length - 1"
            @click="movePopulation(1)"
          />
          <q-btn
            size="sm"
            icon="edit"
            color="primary"
            class="q-ml-sm"
            :label="t('study.edit_population')"
            :disable="busy"
            @click="openEditor({ populationId: population.id })"
          />
          <q-btn
            size="sm"
            icon="delete"
            color="negative"
            class="q-ml-sm"
            :label="t('study.delete_population')"
            :disable="busy"
            @click="toRemove = { population }"
          />
        </div>
      </div>

      <q-card v-if="hasEvents" flat bordered class="q-mb-md">
        <q-card-section class="q-pb-none text-subtitle1">{{ t('study.timeline') }}</q-card-section>
        <q-card-section>
          <study-timeline
            :populations="populations"
            :population-id="population.id ?? ''"
            :selected="expanded ? { populationId: population.id ?? '', dceId: expanded } : undefined"
            @select="(event) => emit('select', event.populationId, event.dceId)"
          >
            <template #actions="{ event }">
              <q-btn
                v-if="canEdit"
                flat
                dense
                round
                size="sm"
                icon="edit"
                :title="t('study.edit_dce')"
                :disable="busy"
                v-close-popup
                @click="openEditor({ populationId: population?.id, dceId: event.dceId, isDce: true })"
              />
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="visibility"
                :title="t('study.show_in_list')"
                v-close-popup
                @click="scrollToEvent(event.dceId)"
              />
            </template>
          </study-timeline>
        </q-card-section>
      </q-card>

      <div class="row q-col-gutter-md">
        <div class="col-12 col-md-6">
          <div class="text-subtitle1 q-mb-sm">
            {{ t('study.definition') }}
          </div>
          <q-card flat bordered>
            <q-card-section>
              <entity-json-form
                :model-value="toModel(population, POPULATION_FIELDS)"
                form-path="/config/population/form"
                readonly
              />
            </q-card-section>
          </q-card>
        </div>
        <div class="col-12 col-md-6">
          <div class="row items-center q-mb-sm">
            <div class="text-subtitle1 col">
              {{ t('study.dces') }}
            </div>
            <q-btn
              v-if="canEdit"
              color="primary"
              icon="add"
              size="sm"
              :label="t('study.add_dce')"
              @click="openEditor({ populationId: population.id, isDce: true })"
              :disable="busy"
            />
          </div>
          <q-list ref="eventList" bordered separator>
            <q-item v-if="events.length > 0" dense class="text-caption text-hint">
              <q-item-section avatar>#</q-item-section>
              <q-item-section>{{ t('name') }}</q-item-section>
            </q-item>
            <q-expansion-item
              v-for="(dce, index) in events"
              :key="dce.id ?? index"
              :data-dce="dce.id"
              class="event-item moved-target"
              :class="{ moved: highlighted === `dce:${dce.id}` }"
              :model-value="expanded === dce.id"
              @update:model-value="(open) => emit('select', population?.id ?? '', open ? dce.id : undefined)"
            >
              <template #header>
                <q-item-section avatar>
                  <move-to-position
                    v-if="canEdit"
                    :position="index + 1"
                    :count="events.length"
                    :disable="busy"
                    @move="(position: number) => moveEventTo(dce, position)"
                  />
                  <span v-else class="event-position text-hint">{{ index + 1 }}.</span>
                </q-item-section>
                <q-item-section>
                  <q-item-label>{{ localized(dce.name, locale) || dce.id }}</q-item-label>
                  <q-item-label caption>
                    {{ t('study.id_label', { id: dce.id }) }} · {{ dcePeriod(dce, t('study.ongoing')) }}
                  </q-item-label>
                </q-item-section>
                <q-item-section side class="text-no-wrap" @click.stop>
                  <div>
                    <template v-if="canEdit">
                      <q-btn
                        flat
                        dense
                        size="sm"
                        icon="arrow_upward"
                        :title="t('members.move_up')"
                        :disable="busy || index === 0"
                        @click="moveEvent(index, -1)"
                      />
                      <q-btn
                        flat
                        dense
                        size="sm"
                        icon="arrow_downward"
                        :title="t('members.move_down')"
                        :disable="busy || index === events.length - 1"
                        @click="moveEvent(index, 1)"
                      />
                      <q-btn
                        flat
                        dense
                        size="sm"
                        icon="edit"
                        color="primary"
                        :label="t('study.edit_dce')"
                        :disable="busy"
                        @click="openEditor({ populationId: population?.id, dceId: dce.id, isDce: true })"
                      />
                      <q-btn
                        flat
                        dense
                        size="sm"
                        icon="content_copy"
                        :title="t('study.clone_dce')"
                        :disable="busy"
                        @click="onClone(dce)"
                      />
                    </template>
                    <q-btn
                      v-if="!hideFiles"
                      flat
                      dense
                      size="sm"
                      icon="folder"
                      :title="t('files.title')"
                      :to="filesRoute(dce)"
                    />
                    <q-btn
                      v-if="canEdit"
                      flat
                      dense
                      size="sm"
                      icon="delete"
                      color="negative"
                      :title="t('delete')"
                      :disable="busy"
                      @click="toRemove = { population, dce }"
                    />
                  </div>
                </q-item-section>
              </template>
              <div v-if="expanded === dce.id" class="q-pa-md">
                <entity-json-form
                  :model-value="toModel(dce, DCE_FIELDS)"
                  form-path="/config/data-collection-event/form"
                  readonly
                />
              </div>
            </q-expansion-item>
            <q-item v-if="events.length === 0">
              <q-item-section class="text-hint">{{ t('study.no_dces') }}</q-item-section>
            </q-item>
          </q-list>
        </div>
      </div>
    </div>

    <confirm-dialog
      :model-value="toRemove !== undefined"
      :title="t(toRemove?.dce ? 'study.delete_dce' : 'study.delete_population')"
      :text="t('study.delete_text', { name: removedName })"
      @update:model-value="toRemove = undefined"
      @confirm="onRemove"
    />
    <study-population-dialog
      v-model="showEditor"
      :study="study"
      :population-id="editor.populationId"
      :dce-id="editor.dceId"
      :is-dce="!!editor.isDce"
      @saved="onSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { useQuasar } from 'quasar';
import type { ComponentPublicInstance } from 'vue';
import type { PopulationDto, PopulationDto_DataCollectionEventDto as DceDto, StudyDto } from 'src/models/Mica';
import ConfirmDialog from 'src/components/ConfirmDialog.vue';
import EntityJsonForm from 'src/components/forms/EntityJsonForm.vue';
import MoveToPosition from 'src/components/studies/MoveToPosition.vue';
import StudyPopulationDialog from 'src/components/studies/StudyPopulationDialog.vue';
import StudyPopulationTabs from 'src/components/studies/StudyPopulationTabs.vue';
import StudyTimeline from 'src/components/studies/StudyTimeline.vue';
import { DCE_FIELDS, POPULATION_FIELDS, toModel } from 'src/composables/useDocumentModel';
import { localized } from 'src/utils/persons';
import { byWeight, cloneEvent, dcePeriod, moveItem } from 'src/utils/studies';

interface Props {
  study: StudyDto;
  /** the id of the population shown, the first one when undefined */
  populationId?: string | undefined;
  /** the id of the event opened */
  dceId?: string | undefined;
  canEdit: boolean;
  /** a change of the study is being saved */
  busy?: boolean;
  /** no link to the event files: they are the current ones (when showing an older revision) */
  hideFiles?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  /** the study with the populations changed, to be saved */
  change: [study: StudyDto, params: Record<string, boolean>];
  /** a population is shown, an event of it opened */
  select: [populationId: string, dceId?: string];
  /** a population or an event was saved, the study is to be reloaded */
  refresh: [];
}>();
const { t, locale } = useI18n();
const $q = useQuasar();

const base = computed(() => `/individual-study/${props.study.id}`);
const populations = computed(() => byWeight(props.study.populations));
const population = computed(
  () => populations.value.find((item) => item.id === props.populationId) ?? populations.value[0],
);
const populationIndex = computed(() => populations.value.findIndex((item) => item.id === population.value?.id));
const events = computed(() => byWeight(population.value?.dataCollectionEvents));
const expanded = computed(() => props.dceId);
/** an event of the population shown is on the timeline (it has a start year) */
const hasEvents = computed(() => events.value.some((dce) => dce.startYear));

/** the population or event edited in the dialog, a new one when its id is undefined */
const editor = ref<{ populationId?: string | undefined; dceId?: string | undefined; isDce?: boolean }>({});
const showEditor = ref(false);

function openEditor(value: typeof editor.value) {
  editor.value = value;
  showEditor.value = true;
}

const eventList = useTemplateRef<ComponentPublicInstance>('eventList');

/** brings the event of the list into view, from the menu of its timeline bar */
function scrollToEvent(dceId: string, block: ScrollLogicalPosition = 'start') {
  const list = eventList.value?.$el as HTMLElement | undefined;
  list?.querySelector(`[data-dce="${CSS.escape(dceId)}"]`)?.scrollIntoView({ behavior: 'smooth', block });
}

function onSaved(populationId: string, dceId?: string) {
  emit('refresh');
  emit('select', populationId, dceId);
}

const toRemove = ref<{ population: PopulationDto; dce?: DceDto }>();
const removedName = computed(() => {
  const removed = toRemove.value?.dce ?? toRemove.value?.population;
  return removed ? localized(removed.name, locale.value) || removed.id : '';
});

function filesRoute(dce: DceDto) {
  const path = `${base.value}/population/${population.value?.id}/data-collection-event/${dce.id}`;
  return { path: `${base.value}/files`, query: { path } };
}

/** the study with the events of the population shown replaced */
function withEvents(dataCollectionEvents: DceDto[]): StudyDto {
  return {
    ...props.study,
    populations: populations.value.map((item) =>
      item.id === population.value?.id ? { ...item, dataCollectionEvents } : item,
    ),
  };
}

function movePopulation(delta: number) {
  // none selected, the first one shown: selected, so that it stays shown once it is no longer the first
  if (props.populationId === undefined && population.value?.id) emit('select', population.value.id, props.dceId);
  emit(
    'change',
    { ...props.study, populations: moveItem(populations.value, populationIndex.value, delta) },
    {
      weightChanged: true,
    },
  );
}

function moveEvent(index: number, delta: number) {
  emit('change', withEvents(moveItem(events.value, index, delta)), { weightChanged: true });
}

/** the item moved to a typed position, highlighted once the study is saved and reloaded with it there */
const moved = ref<{ kind: 'population' | 'dce'; id: string; position: number }>();
/** the item highlighted, `population:<id>` or `dce:<id>` */
const highlighted = ref<string>();
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

function movePopulationTo(position: number) {
  const index = populationIndex.value;
  const id = population.value?.id;
  if (index < 0 || id === undefined || position - 1 === index) return;
  moved.value = { kind: 'population', id, position };
  movePopulation(position - 1 - index);
}

function moveEventTo(dce: DceDto, position: number) {
  const index = events.value.findIndex((item) => item.id === dce.id);
  if (index < 0 || dce.id === undefined || position - 1 === index) return;
  moved.value = { kind: 'dce', id: dce.id, position };
  moveEvent(index, position - 1 - index);
}

// the study is reloaded: the item moved is highlighted when it is at its new position (not when the save
// was cancelled or failed)
watch(
  () => props.study,
  async () => {
    const pending = moved.value;
    moved.value = undefined;
    if (!pending) return;
    const list = pending.kind === 'population' ? populations.value : events.value;
    if (list.findIndex((item) => item.id === pending.id) !== pending.position - 1) return;
    clearTimeout(highlightTimer);
    highlighted.value = `${pending.kind}:${pending.id}`;
    highlightTimer = setTimeout(() => (highlighted.value = undefined), 1500);
    if (pending.kind === 'dce') {
      await nextTick();
      scrollToEvent(pending.id, 'nearest');
    }
  },
);

onBeforeUnmount(() => clearTimeout(highlightTimer));

function onClone(dce: DceDto) {
  $q.dialog({
    title: t('study.clone_dce'),
    message: t('study.clone_dce_text', { name: localized(dce.name, locale.value) || dce.id }),
    prompt: { model: '1', type: 'number', isValid: (value: string) => Number(value) >= 1 && Number(value) <= 50 },
    cancel: true,
  }).onOk((value: string) => {
    if (population.value) emit('change', withEvents(cloneEvent(population.value, dce, Number(value))), {});
  });
}

function onRemove() {
  const removed = toRemove.value;
  if (!removed) return;
  if (removed.dce) {
    emit('change', withEvents(events.value.filter((item) => item.id !== removed.dce?.id)), {});
  } else {
    const remaining = populations.value.filter((item) => item.id !== removed.population.id);
    emit('change', { ...props.study, populations: remaining }, {});
  }
}
</script>

<style scoped>
/* brought into view below the fixed header */
.event-item {
  scroll-margin-top: 64px;
}

/* the id of the population aligned with its number, a button indented by its padding: the dense padding
of a button ($button-dense-padding, 0.285em) at the size of the title (text-h6, 1.25rem) */
.population-id--under-button {
  padding-left: calc(1.25rem * 0.285);
}

/* the position of an event when it cannot be moved, aligned as the button that moves it */
.event-position {
  padding: 0 8px;
  font-variant-numeric: tabular-nums;
}

/* an item just moved to a typed position, highlighted for a moment */
.moved-target {
  transition: background-color 1s;
}

.moved-target.moved {
  background-color: rgba(255, 193, 7, 0.2);
  transition: none;
}
</style>
