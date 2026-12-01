<script lang="ts">
  import { page } from '$app/state';
  import PendingForm from '#lib/components/PendingForm.svelte';
  import type { Service } from '#generated/com-bryzek-apibuilder-spec.ts';
  import VisibilitySelect from '#lib/components/VisibilitySelect.svelte';
  import FormErrors from '#lib/components/FormErrors.svelte';
  import ConfirmDelete from '#lib/components/ConfirmDelete.svelte';
  import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
  import type { ApplicationState } from './+page.server.ts';

  interface Props {
    data: {
      isAdmin: boolean;
      service: Service;
      application: Promise<ApplicationState>;
    };
    form: {
      errors?: { message: string }[];
    } | null;
  }

  let { data, form }: Props = $props();

  const service = $derived(data.service);
</script>

<svelte:head>
  <title>Settings - {service.name} - API Builder</title>
</svelte:head>

<div class="max-w-2xl space-y-8">
  <h2 class="text-ab-dark-blue text-xl font-bold">Application Settings</h2>

  <FormErrors errors={form?.errors} class="" />

  <!-- Visibility -->
  <!--
    Both forms on this page post to actions that require `requireAdminForAction`, so rendering
    them to everyone offered controls the server was always going to refuse. Every sibling
    org-admin page already gates this way (`details`, `domains`, `members`); this page declared
    `isMember` in its props and then never read it, so the check was clearly intended and dropped.
  -->
  {#if data.isAdmin}
    <div class="card">
      <h3 class="text-ab-dark-blue mb-4 text-lg font-semibold">Visibility</h3>
      <!-- The control appears once the application (`later:application`) answers: shown before it,
           it would start on a visibility nobody read. -->
      {#await data.application then loaded}
        {#if loaded.loadError}
          <LoadErrorBanner error={loaded.loadError} />
        {:else if loaded.application}
          {@const application = loaded.application}
          <PendingForm action="?/updateVisibility" class="space-y-4">
            {#snippet children(pending)}
              <VisibilitySelect value={application.visibility} />
              <button type="submit" class="btn-primary" disabled={pending}>
                {pending ? 'Updating…' : 'Update Visibility'}
              </button>
            {/snippet}
          </PendingForm>
        {/if}
      {/await}
    </div>

    <!-- Delete -->
    <div class="card border border-red-200">
      <h3 class="mb-4 text-lg font-semibold text-red-700">Danger Zone</h3>

      <p class="text-ab-gray mb-4 text-sm">Permanently delete this application and all its versions. This cannot be undone.</p>
      <ConfirmDelete noun="Application" action="?/deleteApp" resetKey="{page.params.orgKey}/{page.params.appKey}">
        {#snippet message()}
          Are you sure you want to delete <strong>{service.name}</strong>? This action cannot be undone.
        {/snippet}
      </ConfirmDelete>
    </div>
  {:else}
    <div class="card">
      <p class="text-ab-gray text-sm">Only an administrator of this organization can change these settings.</p>
    </div>
  {/if}
</div>
