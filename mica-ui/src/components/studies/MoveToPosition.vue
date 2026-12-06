<template>
  <!-- a click or a key (Enter in the popup, then focus back on the button) does not reach the row it is in:
  it would open or close an event -->
  <span @click.stop @keyup.stop>
    <q-btn
      flat
      dense
      no-caps
      color="primary"
      :size="inherit ? undefined : 'sm'"
      :label="`${position}.`"
      :title="t('study.move_title')"
      :aria-label="t('study.move_label', { position })"
      :disable="disable || count < 2"
      class="move-to-position"
      :class="{ 'move-to-position--inherit': inherit }"
      @click="onOpen"
    >
      <!-- centred under the number, a little apart from it: clear of the title the number is in -->
      <q-menu
        v-model="open"
        no-parent-event
        anchor="bottom middle"
        self="top middle"
        :offset="[0, 4]"
        @show="onShow"
      >
        <q-card class="move-to-position__card">
          <q-card-section class="q-pb-none">
            <!-- above the field, not its floating label: the selected number would overlap it -->
            <div class="text-caption text-hint">{{ t('study.move_to_position', { count }) }}</div>
            <!-- the error takes room only when shown: Cancel and Move stay close to the field -->
            <q-input
              ref="input"
              v-model="value"
              type="number"
              min="1"
              :max="count"
              dense
              hide-bottom-space
              :aria-label="t('study.move_to_position', { count })"
              :error="error !== ''"
              :error-message="error"
              @keydown="onKeydown"
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat dense color="primary" :label="t('cancel')" @click="open = false" />
            <q-btn flat dense color="primary" :label="t('study.move')" :disable="!valid" @click="apply" />
          </q-card-actions>
        </q-card>
      </q-menu>
    </q-btn>
  </span>
</template>

<script setup lang="ts">
import type { QInput } from 'quasar';

interface Props {
  /** the place of the item in its list, from 1 */
  position: number;
  /** the number of items in the list */
  count: number;
  /** the number has the size of the text around it (a title), else it is small (a row) */
  inherit?: boolean;
  disable?: boolean;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  /** the item is to be moved to this position, from 1, other than its own */
  move: [position: number];
}>();
const { t } = useI18n();

const open = ref(false);
/** the number field's value, a string or a number */
const value = ref<string | number | null>('');
const input = useTemplateRef<QInput>('input');

const typed = computed(() => String(value.value ?? '').trim());
/** the position typed, NaN when it is not a whole number */
const target = computed(() => (/^\d+$/.test(typed.value) ? Number(typed.value) : NaN));
const inRange = computed(() => target.value >= 1 && target.value <= props.count);
const valid = computed(() => inRange.value && target.value !== props.position && !props.disable);
const error = computed(() =>
  typed.value === '' || inRange.value ? '' : t('study.position_range', { count: props.count }),
);

/** Enter applies; a character other than a digit is not typed (a number field takes e, -, + and .) */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    apply();
  } else if (event.key.length === 1 && !/\d/.test(event.key) && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
  }
}

function onOpen() {
  value.value = String(props.position);
  open.value = true;
}

function onShow() {
  input.value?.focus();
  input.value?.select();
}

function apply() {
  if (!valid.value) return;
  open.value = false;
  emit('move', target.value);
}

// a save started elsewhere: the positions may change
watch(
  () => props.disable,
  (disable) => {
    if (disable) open.value = false;
  },
);
</script>

<style scoped>
/* blue as the other buttons that can be clicked, pale blue when hovered (the flat button's own background) */
.move-to-position {
  font-variant-numeric: tabular-nums;
}

/* in a title, at its size: no negative margin to align it, the tab panels clip what passes their edge */
.move-to-position--inherit {
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
}

.move-to-position__card {
  width: 240px;
}
</style>
