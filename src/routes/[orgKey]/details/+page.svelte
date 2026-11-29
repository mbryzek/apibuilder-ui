<script lang="ts">
  import PendingForm from '#lib/components/PendingForm.svelte';
  import FormField from '#lib/components/FormField.svelte';
  import type { Organization } from '#generated/com-bryzek-apibuilder.ts';
  import type { ApiErrorItem } from '#lib/api/error-handler.ts';
  import type { Visibility } from '#generated/com-bryzek-apibuilder.ts';
  import { OFFERED_VISIBILITIES } from '#lib/utils/visibility.ts';
  import FormErrors from '#lib/components/FormErrors.svelte';
  import Banner from '#lib/components/Banner.svelte';

  interface Props {
    data: {
      org: Organization;
      isAdmin: boolean;
    };
    form: { errors?: ApiErrorItem[]; name?: string; namespace?: string; key?: string; visibility?: Visibility | null } | null;
  }

  let { data, form: formResult }: Props = $props();

  const org = $derived(data.org);
  let showDeleteConfirm = $state(false);
</script>

<svelte:head>
  <title>Details - {org.name} - API Builder</title>
</svelte:head>

<div>
  <h1 class="text-ab-dark-blue mb-6 text-2xl font-bold">Organization Details</h1>

  <FormErrors errors={formResult?.errors} />

  {#if data.isAdmin}
    <PendingForm action="?/update">
      {#snippet children(pending)}
        <div class="max-w-lg space-y-4">
          <FormField label="Name" name="name" value={formResult?.name ?? org.name} />
          <FormField label="Key" name="key" value={formResult?.key ?? org.key} />
          <FormField label="Namespace" name="namespace" value={formResult?.namespace ?? org.namespace} />
          <div>
            <label for="visibility" class="text-ab-dark-blue mb-1 block text-sm font-medium">Visibility</label>
            <select id="visibility" name="visibility" class="input-field w-full rounded-lg border px-3 py-2">
              {#each OFFERED_VISIBILITIES as v (v)}
                <option value={v} selected={(formResult?.visibility ?? org.visibility) === v}>{v}</option>
              {/each}
            </select>
          </div>
          <div>
            <button type="submit" class="btn-primary" disabled={pending}>
              {pending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      {/snippet}
    </PendingForm>

    <div class="mt-12 border-t border-red-200 pt-8">
      <h2 class="mb-2 text-lg font-bold text-red-600">Danger Zone</h2>
      <p class="text-ab-gray mb-4 text-sm">Deleting an organization is permanent and cannot be undone.</p>

      {#if showDeleteConfirm}
        <Banner class="">
          <p class="mb-3 text-sm">Are you sure you want to delete <strong>{org.name}</strong>?</p>
          <PendingForm action="?/delete" class="flex gap-3">
            {#snippet children(pending)}
              <button type="submit" class="btn-danger" disabled={pending}>
                {pending ? 'Deleting…' : 'Yes, delete'}
              </button>
              <button type="button" class="btn-secondary" disabled={pending} onclick={() => (showDeleteConfirm = false)}>Cancel</button>
            {/snippet}
          </PendingForm>
        </Banner>
      {:else}
        <button type="button" class="btn-danger" onclick={() => (showDeleteConfirm = true)}>Delete Organization</button>
      {/if}
    </div>
  {:else}
    <dl class="max-w-lg space-y-4">
      <div>
        <dt class="text-ab-gray text-sm font-medium">Name</dt>
        <dd class="text-ab-dark-blue">{org.name}</dd>
      </div>
      <div>
        <dt class="text-ab-gray text-sm font-medium">Key</dt>
        <dd class="text-ab-dark-blue">{org.key}</dd>
      </div>
      <div>
        <dt class="text-ab-gray text-sm font-medium">Namespace</dt>
        <dd class="text-ab-dark-blue">{org.namespace}</dd>
      </div>
      <div>
        <dt class="text-ab-gray text-sm font-medium">Visibility</dt>
        <dd class="text-ab-dark-blue">{org.visibility}</dd>
      </div>
    </dl>
  {/if}
</div>
