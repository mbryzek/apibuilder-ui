<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    open: boolean;
    class?: string;
    children: Snippet;
  }

  let { open = $bindable(), class: className = '', children }: Props = $props();
</script>

<button type="button" class="flex items-center gap-2 text-sm font-medium {className}" aria-expanded={open} onclick={() => (open = !open)}>
  <svg
    aria-hidden="true"
    class="h-4 w-4 transition-transform {open ? 'rotate-90' : ''}"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path>
  </svg>
  {@render children()}
</button>
