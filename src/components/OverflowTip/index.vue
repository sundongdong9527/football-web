<template>
  <el-tooltip
    :content="content"
    :disabled="!content || (disableIfFit && !isOverflow)"
    placement="top"
    effect="light"
    :show-after="150"
    :teleported="true"
    popper-class="lp-overflow-tooltip"
    :popper-options="popperOptions"
  >
    <span ref="rootRef" class="lp-overflow-tip">
      <slot>{{ content }}</slot>
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    content?: string | null;
    /** When true, hide the tooltip unless the text is actually clipped. */
    disableIfFit?: boolean;
  }>(),
  { content: '', disableIfFit: true },
);

const rootRef = ref<HTMLElement | null>(null);
const isOverflow = ref(false);
let ro: ResizeObserver | null = null;

const popperOptions = {
  strategy: 'fixed' as const,
  modifiers: [
    { name: 'preventOverflow', options: { padding: 8, boundary: 'viewport' } },
    { name: 'flip', options: { padding: 8 } },
  ],
};

function measure() {
  const el = rootRef.value;
  if (!el) {
    isOverflow.value = false;
    return;
  }
  isOverflow.value = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
}

onMounted(() => {
  void nextTick(measure);
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    ro = new ResizeObserver(() => measure());
    ro.observe(rootRef.value);
  }
});

onBeforeUnmount(() => {
  ro?.disconnect();
  ro = null;
});

watch(
  () => props.content,
  () => void nextTick(measure),
);
</script>

<style scoped>
.lp-overflow-tip {
  display: block;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
