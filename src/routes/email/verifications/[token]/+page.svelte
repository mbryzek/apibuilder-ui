<script lang="ts">
  /**
   * Opening the link spends nothing: the page asks, and the button's POST spends the token. Its
   * answer is one of `verified`, `invalid` (a token the platform does not hold) and `unavailable`
   * (our side failing while the link is still good, so the button is offered again).
   */
  import { enhance } from '$app/forms';
  import { Submission } from 'ui/submission.ts';
  import type { ActionData } from './$types';

  interface Props {
    form: ActionData;
  }

  let { form }: Props = $props();

  const confirm = new Submission();

  const HEADINGS: Record<string, string> = {
    ask: 'Confirm your email address',
    verified: 'Email verified',
    invalid: 'This link is no longer valid',
    unavailable: 'We could not verify your email'
  };

  let outcome = $derived(form?.outcome ?? 'ask');
  let heading = $derived(HEADINGS[outcome]);
</script>

<svelte:head>
  <title>{heading} - API Builder</title>
</svelte:head>

<div class="page-container">
  <div class="mx-auto mt-24 max-w-md text-center" data-testid="email-verification-{outcome}">
    <h1 class="text-ab-dark-blue mb-4 text-2xl font-bold">{heading}</h1>
    {#if outcome === 'verified'}
      <p class="text-ab-gray mb-6">Thank you for confirming your email address.</p>
      <a href="/" class="btn-primary inline-block"> Continue to API Builder </a>
    {:else if outcome === 'invalid'}
      <p class="text-ab-gray mb-6">That verification link is no longer valid. Please request a new one.</p>
      <a href="/" class="btn-primary inline-block"> Continue to API Builder </a>
    {:else}
      {#if outcome === 'unavailable'}
        <p class="text-ab-gray mb-6" role="alert">Something went wrong on our end. Your link is still good. Try again in a few minutes.</p>
      {:else}
        <p class="text-ab-gray mb-6">
          Confirm only if you signed up with this address or asked to add it. Confirming connects it to your account, so one sign-in reaches
          every site where you use it.
        </p>
      {/if}
      <form method="POST" use:enhance={confirm.enhance()}>
        <button type="submit" class="btn-primary" disabled={confirm.pending()} aria-busy={confirm.pending()}>
          {confirm.pending() ? 'Confirming…' : outcome === 'unavailable' ? 'Try Again' : 'Confirm my email'}
        </button>
      </form>
    {/if}
  </div>
</div>
