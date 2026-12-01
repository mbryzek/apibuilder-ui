<script lang="ts">
  // One ConfirmDelete with a fixed message, its record named by a prop a spec changes.
  // Mounted by src/lib/components/ConfirmDelete.test.ts.
  import ConfirmDelete from '#lib/components/ConfirmDelete.svelte';

  interface Props {
    resetKey: string;
  }

  let { resetKey }: Props = $props();
</script>

<ConfirmDelete noun="Widget" action="?/delete" {resetKey}>
  {#snippet message()}
    Are you sure you want to delete <strong>{resetKey}</strong>?
  {/snippet}
</ConfirmDelete>
