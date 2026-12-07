<script lang="ts">
  import PendingForm from '#lib/components/PendingForm.svelte';
  import FormField from '#lib/components/FormField.svelte';
  import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
  import { invalidate } from '$app/navigation';
  import { visibilityAwareInterval } from '@mbryzek/sveltekit/utils/polling';
  import type { LoadError } from '#lib/api/load-error.ts';
  import type { Organization } from '#generated/com-bryzek-apibuilder.ts';
  import FormErrors from '#lib/components/FormErrors.svelte';

  interface Props {
    data: {
      org: Organization;
      isMember: boolean;
      membershipLoadError: LoadError | null;
      upload: { pending: boolean; errors: { message: string }[]; loadError: LoadError | null } | null;
    };
    form: {
      errors?: { message: string }[];
      appKey?: string;
    } | null;
  }

  let { data, form }: Props = $props();

  const org = $derived(data.org);
  let fileName = $state('');
  const pendingUpload = $derived(data.upload?.pending ?? false);

  const POLL_MS = 2000;
  $effect(() => {
    if (!pendingUpload) return;
    return visibilityAwareInterval(() => invalidate('app:upload'), POLL_MS, { immediate: false });
  });
</script>

<svelte:head>
  <title>Upload API - {org.name} - API Builder</title>
</svelte:head>

<div class="max-w-2xl">
  <h1 class="text-ab-dark-blue mb-6 text-2xl font-bold">Upload API Specification</h1>

  <!--
    The action requires membership, so rendering the form to everyone offered a control the server
    was always going to refuse — a non-member filled in the whole thing, chose a file, and got a
    bare 403. Every sibling org write gates its page the same way.
  -->
  <!-- Unreadable memberships are not "not a member": the layout's banner says what happened. -->
  {#if data.membershipLoadError}
    <p class="text-ab-gray text-sm">Reload the page to upload a specification.</p>
  {:else if !data.isMember}
    <div class="card">
      <p class="text-ab-gray text-sm">Only a member of this organization can upload a specification.</p>
    </div>
  {:else if pendingUpload}
    {#if data.upload?.loadError}<LoadErrorBanner error={data.upload.loadError} />{/if}
    <div class="card" role="status">
      <p class="text-ab-gray text-sm">Uploading and validating your specification…</p>
    </div>
  {:else}
    {#if data.upload?.loadError}<LoadErrorBanner error={data.upload.loadError} />{/if}
    <FormErrors errors={form?.errors ?? data.upload?.errors} />

    <PendingForm enctype="multipart/form-data" class="space-y-5">
      {#snippet children(pending)}
        <div>
          <label for="file" class="mb-1 block text-sm font-medium text-gray-700">api.json File</label>
          <div class="relative">
            <input
              type="file"
              id="file"
              name="file"
              accept=".json"
              class="file:bg-ab-blue hover:file:bg-ab-light-blue block w-full text-sm text-gray-500 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              onchange={(e) => {
                const input = e.currentTarget as HTMLInputElement;
                fileName = input.files?.[0]?.name ?? '';
              }}
            />
          </div>
          {#if fileName}
            <p class="text-ab-gray mt-1 text-sm">Selected: {fileName}</p>
          {/if}
        </div>

        <FormField
          label="Application Key"
          name="app_key"
          placeholder="e.g. my-api"
          value={form?.appKey ?? ''}
          hint="Optional — derived from the spec name if omitted."
        />

        <div class="flex gap-3 pt-2">
          <button type="submit" class="btn-primary" disabled={pending}>
            {pending ? 'Uploading…' : 'Upload'}
          </button>
          <a href="/{org.key}" class="btn-secondary inline-block text-center">Cancel</a>
        </div>
      {/snippet}
    </PendingForm>
  {/if}
</div>
