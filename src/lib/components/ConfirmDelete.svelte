<script lang="ts">
  /**
   * ConfirmDelete Component
   *
   * The one confirm-before-delete: a "Delete <thing>" button that opens a warning with a danger
   * submit ("Yes, Delete <thing>", reading "Deleting…" while the request is on its way) and Cancel.
   *
   * The open confirmation belongs to ONE record. SvelteKit reuses a page for a link to another record
   * on the same route, so `resetKey` names the record (its path or id): the confirmation is a writable
   * derived of it, assignable, and closed again whenever the key changes, so it never offers to delete
   * a record nobody chose. ISS-37635
   */
  import type { Snippet } from 'svelte';
  import Banner from '#lib/components/Banner.svelte';
  import PendingForm from '#lib/components/PendingForm.svelte';

  interface Props {
    /** What is deleted, as it reads after "Delete": `Version`, `Token`. */
    noun: string;
    /** The form action that deletes it. */
    action: string;
    /** Identifies the record; a change closes an open confirmation. */
    resetKey: string;
    /** The warning shown once the trigger is clicked. */
    message: Snippet;
    /** A small trigger, for a toolbar of small controls. */
    compact?: boolean | undefined;
    /** Classes for the confirmation box — placement, usually. */
    class?: string | undefined;
  }

  let { noun, action, resetKey, message, compact = false, class: className = '' }: Props = $props();

  function closedFor(key: string): boolean {
    void key;
    return false;
  }
  let open = $derived(closedFor(resetKey));

  const triggerClass = $derived(
    compact
      ? 'rounded-md border border-red-300 px-3.5 py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-600 hover:text-white'
      : 'btn-danger'
  );
</script>

{#if open}
  <Banner class={className}>
    <div class="mb-3 text-sm font-medium">{@render message()}</div>
    <PendingForm {action} class="flex gap-3">
      {#snippet children(pending)}
        <button type="submit" class="btn-danger" disabled={pending}>
          {pending ? 'Deleting…' : `Yes, Delete ${noun}`}
        </button>
        <button type="button" class="btn-secondary" disabled={pending} onclick={() => (open = false)}>Cancel</button>
      {/snippet}
    </PendingForm>
  </Banner>
{:else}
  <button type="button" class={triggerClass} onclick={() => (open = true)}>Delete {noun}</button>
{/if}
