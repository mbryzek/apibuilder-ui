<script lang="ts">
  import type { ApiErrorItem } from '#lib/api/error-handler.ts';
  import type { Token } from '#generated/com-bryzek-platform.ts';
  import FormErrors from '#lib/components/FormErrors.svelte';
  import ConfirmDelete from '#lib/components/ConfirmDelete.svelte';

  interface Props {
    data: { token: Token };
    form: { errors?: ApiErrorItem[] } | null;
  }

  let { data, form: formResult }: Props = $props();

  const token = $derived(data.token);
</script>

<svelte:head>
  <title>API Token - API Builder</title>
</svelte:head>

<div class="page-container">
  <div class="mb-6">
    <a href="/tokens" class="text-ab-blue hover:text-ab-dark-blue text-sm">&larr; Back to Tokens</a>
  </div>

  <h1 class="text-ab-dark-blue mb-6 text-2xl font-bold">API Token</h1>

  <FormErrors errors={formResult?.errors} />

  <div class="card mb-6">
    <dl class="space-y-3">
      <div>
        <dt class="text-ab-gray mb-1 text-sm font-semibold">Token</dt>
        <dd class="text-ab-dark-blue font-mono text-sm">{token.masked_token}</dd>
      </div>
      {#if token.description}
        <div>
          <dt class="text-ab-gray mb-1 text-sm font-semibold">Description</dt>
          <dd class="text-ab-dark-blue text-sm">{token.description}</dd>
        </div>
      {/if}
      <div>
        <dt class="text-ab-gray mb-1 text-sm font-semibold">Created</dt>
        <dd class="text-ab-dark-blue text-sm">{new Date(token.created_at).toLocaleString()}</dd>
      </div>
      {#if token.expires_at}
        <div>
          <dt class="text-ab-gray mb-1 text-sm font-semibold">Expires</dt>
          <dd class="text-ab-dark-blue text-sm">{new Date(token.expires_at).toLocaleString()}</dd>
        </div>
      {/if}
    </dl>
  </div>

  <div>
    <ConfirmDelete noun="Token" action="?/delete" resetKey={token.id}>
      {#snippet message()}
        Are you sure you want to delete this token? This cannot be undone.
      {/snippet}
    </ConfirmDelete>
  </div>
</div>
