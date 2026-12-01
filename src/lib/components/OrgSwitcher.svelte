<script lang="ts">
  import { page } from '$app/state';
  import PanelMenu from '#lib/components/PanelMenu.svelte';
  import type { MyOrgs } from '#lib/my-orgs.ts';

  /**
   * The organization switcher: on every signed-in page, the name of the organization being viewed
   * (the member's first when none is), and a menu of the member's other organizations. A member of
   * one organization sees its name as a link and no menu. It sits in the header beside the account
   * menu, never inside it: the account menu holds the person's profile and log out alone
   * (rules/frontend.account.menu.mdc).
   *
   * The list streams from the root layout; the switcher renders when the memberships read answers.
   */
  interface Props {
    myOrgs: Promise<MyOrgs> | undefined;
    /** `down` in the header; `up` at the bottom of the slide-out menu. */
    placement: 'up' | 'down';
  }

  let { myOrgs, placement }: Props = $props();

  let resolved = $state<MyOrgs | null>(null);

  $effect(() => {
    let current = true;
    resolved = null;
    void myOrgs?.then((value) => {
      if (current) resolved = value;
    });
    return () => {
      current = false;
    };
  });

  const LABEL_LENGTH = 12;

  const currentKey = $derived(page.params['orgKey']);
  const shown = $derived(resolved?.orgs.find((org) => org.key === currentKey) ?? resolved?.orgs[0]);
  const others = $derived(resolved?.orgs.filter((org) => org.key !== shown?.key) ?? []);
  const label = $derived(shortName(shown?.name ?? 'Organizations'));

  function shortName(name: string): string {
    return name.length > LABEL_LENGTH ? `${name.slice(0, LABEL_LENGTH)}...` : name;
  }
</script>

{#snippet buildingIcon()}
  <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
    <path
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
    ></path>
  </svg>
{/snippet}

{#if resolved !== null && (others.length > 0 || resolved.loadError)}
  <div class="relative min-w-0">
    <PanelMenu
      menuLabel="Organizations"
      {placement}
      width="w-64"
      class="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
      aria-label="Switch organization"
      title={shown?.name}
    >
      {#snippet trigger()}
        {@render buildingIcon()}
        <span class="min-w-0 flex-1 truncate text-left whitespace-nowrap">{label}</span>
      {/snippet}
      {#if resolved.loadError}
        <p class="px-4 py-2 text-sm text-red-700" role="alert">{resolved.loadError.message}</p>
      {/if}
      {#each others as org (org.key)}
        <a
          href="/{org.key}"
          role="menuitem"
          tabindex="-1"
          class="hover:bg-ab-light-gray block truncate px-4 py-2 text-sm text-gray-700 transition-colors"
        >
          {org.name}
        </a>
      {/each}
    </PanelMenu>
  </div>
{:else if shown}
  <a
    href="/{shown.key}"
    class="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
    title={shown.name}
    aria-label="Organization {shown.name}"
  >
    {@render buildingIcon()}
    <span class="min-w-0 truncate whitespace-nowrap">{label}</span>
  </a>
{/if}
