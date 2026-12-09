<template>
  <div>
    <div class="row items-center q-gutter-sm q-mb-md">
      <q-btn
        v-if="peopleQuery"
        color="secondary"
        icon="groups"
        :label="t('members.associated_people')"
        size="sm"
        @click="showPeople = true"
      />
    </div>
    <q-spinner-dots v-if="loading" color="primary" size="2em" />
    <div v-else class="members-grid">
      <q-card v-for="item in members" :key="item.role" flat bordered>
        <q-card-section class="row items-center q-py-sm">
          <div class="text-subtitle1 col">{{ roleLabel(item.role) }}</div>
          <q-btn
            v-if="canEdit && authStore.canEditMembers"
            flat
            dense
            size="sm"
            icon="add"
            color="primary"
            :label="t('add')"
            :disable="working"
            @click="onShowAdd(item)"
          />
        </q-card-section>
        <q-separator />
        <q-list dense separator>
          <q-item
            v-for="(person, index) in item.persons"
            :key="person.id ?? index"
            :draggable="canEdit && !working"
            :class="{ 'bg-blue-1': dragOver === `${item.role}:${index}` }"
            @dragstart="onDragStart($event, item, index)"
            @dragover="onDragOver($event, item, index)"
            @dragleave="dragOver = undefined"
            @drop="onDrop(item, index)"
            @dragend="dragged = dragOver = undefined"
          >
            <q-item-section v-if="canEdit" avatar class="cursor-move" style="min-width: 0">
              <q-icon name="drag_indicator" color="grey" :title="t('members.drag')" />
            </q-item-section>
            <q-item-section>
              <q-item-label>
                <!-- the person page is reserved to administrators -->
                <router-link
                  v-if="authStore.isAdministrator"
                  :to="{ path: `/persons/${person.id}`, query: { from: route.fullPath } }"
                  class="text-primary"
                >{{ titledName(person) }}</router-link>
                <template v-else>{{ titledName(person) }}</template>
              </q-item-label>
              <q-item-label v-if="person.institution" caption>
                {{ localized(person.institution.name, locale) }}
              </q-item-label>
            </q-item-section>
            <q-item-section v-if="canEdit" side class="row no-wrap">
              <div class="text-no-wrap">
                <q-btn
                  flat
                  dense
                  size="sm"
                  icon="arrow_upward"
                  :title="t('members.move_up')"
                  :disable="working || index === 0"
                  @click="onMove(item, person, -1)"
                />
                <q-btn
                  flat
                  dense
                  size="sm"
                  icon="arrow_downward"
                  :title="t('members.move_down')"
                  :disable="working || index === item.persons.length - 1"
                  @click="onMove(item, person, 1)"
                />
                <q-btn
                  v-if="authStore.canEditMembers"
                  flat
                  dense
                  size="sm"
                  icon="delete"
                  color="negative"
                  :title="t('delete')"
                  :disable="working"
                  @click="toRemove = { role: item.role, person }"
                />
              </div>
            </q-item-section>
          </q-item>
          <q-item v-if="item.persons.length === 0">
            <q-item-section class="text-hint">{{ t('members.none') }}</q-item-section>
          </q-item>
        </q-list>
      </q-card>
    </div>

    <add-member-dialog
      v-model="showAdd"
      :role="roleLabel(addRole?.role ?? '')"
      :exclude="(addRole?.persons ?? []).map((person) => person.id ?? '')"
      :membership="addRole ? { parent, parentId, role: addRole.role } : undefined"
      @add="onAdd"
      @created="load"
    />
    <network-people-dialog v-if="network" v-model="showPeople" :network="network" />

    <confirm-dialog
      :model-value="toRemove !== undefined"
      :title="t('members.remove_title')"
      :text="t('members.remove_text', { name: fullName(toRemove?.person), role: roleLabel(toRemove?.role ?? '') })"
      @update:model-value="toRemove = undefined"
      @confirm="onRemove"
    />
  </div>
</template>

<script setup lang="ts">
import type { NetworkDto, PersonDto, StudyDto } from 'src/models/Mica';
import ConfirmDialog from 'src/components/ConfirmDialog.vue';
import { useRoleLabels } from 'src/composables/useRoleLabels';
import AddMemberDialog from 'src/components/persons/AddMemberDialog.vue';
import NetworkPeopleDialog from 'src/components/networks/NetworkPeopleDialog.vue';
import { usePersonsStore } from 'src/stores/persons';
import { notifyError } from 'src/utils/notify';
import { associatedPeopleQuery } from 'src/utils/networks';
import {
  fullName,
  localized,
  membersByRole,
  moveMember,
  titledName,
  type MembersParent,
  type RoleMembers,
} from 'src/utils/persons';

type Document = NetworkDto | StudyDto;

interface Props {
  /** the network or the study (individual study or initiative) */
  document: Document;
  parent: MembersParent;
  canEdit: boolean;
  /** a change of the network is being saved */
  busy?: boolean;
}

const props = defineProps<Props>();
/** the document with the members order changed, to be saved */
const emit = defineEmits<{ change: [document: Document] }>();
const { t, locale } = useI18n();
const personsStore = usePersonsStore();
const route = useRoute();
const authStore = useAuthStore();
const systemStore = useSystemStore();
const { roleLabel } = useRoleLabels();

const loading = ref(false);
const saving = ref(false);
const working = computed(() => props.busy || saving.value);
const persons = ref<PersonDto[]>([]);
const parentId = computed(() => props.document.id ?? '');
const members = computed(() =>
  membersByRole(
    persons.value,
    props.parent,
    parentId.value,
    systemStore.configuration.roles ?? [],
    props.document.membershipSortOrder,
  ),
);
/** the document when it is a network, its members can be completed by the associated people */
const network = computed(() => (props.parent === 'network' ? (props.document as NetworkDto) : undefined));
const peopleQuery = computed(() => (network.value ? associatedPeopleQuery(network.value) : undefined));

const showAdd = ref(false);
const addRole = ref<RoleMembers>();
const showPeople = ref(false);
const toRemove = ref<{ role: string; person: PersonDto }>();

async function load() {
  loading.value = true;
  try {
    persons.value = await personsStore.fetchMembers(props.parent, parentId.value);
  } catch (error) {
    persons.value = [];
    notifyError(error);
  } finally {
    loading.value = false;
  }
}

/** changes a role of the person in the document, then reloads the members */
async function changeRole(change: () => Promise<unknown>) {
  saving.value = true;
  try {
    await change();
    await load();
  } catch (error) {
    notifyError(error);
  } finally {
    saving.value = false;
  }
}

function onShowAdd(item: RoleMembers) {
  addRole.value = item;
  showAdd.value = true;
}

async function onAdd(person: PersonDto) {
  const role = addRole.value?.role;
  const id = person.id;
  if (role && id) await changeRole(() => personsStore.addRole(id, props.parent, parentId.value, role));
}

async function onRemove() {
  const removed = toRemove.value;
  const id = removed?.person.id;
  if (removed && id) await changeRole(() => personsStore.removeRole(id, props.parent, parentId.value, removed.role));
}

/** the member being dragged, to be moved within its role */
const dragged = ref<{ role: string; index: number }>();
const dragOver = ref<string>();

function onDragStart(event: DragEvent, item: RoleMembers, index: number) {
  dragged.value = { role: item.role, index };
  // required by Firefox to start the drag
  event.dataTransfer?.setData('text/plain', item.persons[index]?.id ?? '');
}

function onDragOver(event: DragEvent, item: RoleMembers, index: number) {
  if (dragged.value?.role !== item.role) return;
  event.preventDefault();
  dragOver.value = `${item.role}:${index}`;
}

function onDrop(item: RoleMembers, index: number) {
  const from = dragged.value;
  dragged.value = dragOver.value = undefined;
  const person = from && item.persons[from.index];
  if (person && from.role === item.role && from.index !== index) onMove(item, person, index - from.index);
}

function onMove(item: RoleMembers, person: PersonDto, delta: number) {
  emit('change', {
    ...props.document,
    membershipSortOrder: moveMember(members.value, item.role, person.id ?? '', delta),
  });
}

watch(parentId, load, { immediate: true });
</script>

<style scoped>
/* masonry: the cards pile up in their column, ordered top to bottom then left to right */
.members-grid {
  columns: 1;
  column-gap: 16px;
}

.members-grid > .q-card {
  break-inside: avoid;
  margin-bottom: 16px;
}

@media (min-width: 1024px) {
  .members-grid {
    columns: 2;
  }
}
</style>
