<script setup lang="ts">
import { computed } from 'vue'
import { renderLatexText } from '../utils/latex'

const props = defineProps<{ text?: string }>()

const html = computed(() => renderLatexText(props.text || ''))
</script>

<template>
  <div class="latex-text" v-html="html" />
</template>

<style scoped>
.latex-text {
  color: inherit;
  line-height: inherit;
  word-break: break-word;
}
.latex-text :deep(.katex-display) {
  margin: 0.4em 0;
}
</style>
