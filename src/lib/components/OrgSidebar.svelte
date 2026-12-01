<script lang="ts">
  import { page } from '$app/state';
  import { buildOrgLinks } from '#lib/utils/org-nav.ts';
  import AccountMenu from '#lib/components/AccountMenu.svelte';
  import SidebarLinks from '#lib/components/SidebarLinks.svelte';
  import SidebarToggle from '#lib/components/SidebarToggle.svelte';

  interface Props {
    orgKey: string;
    isMember: boolean;
    isAdmin: boolean;
  }

  let { orgKey, isMember, isAdmin }: Props = $props();

  const session = $derived(page.data.session);

  const links = $derived(buildOrgLinks(orgKey, isMember, isAdmin));

  let mobileOpen = $state(false);
</script>

<!-- Mobile nav -->
{#if links.length > 0}
  <nav class="mb-4 md:hidden" aria-label="Organization navigation">
    <SidebarToggle bind:open={mobileOpen} class="text-ab-blue">Organization Menu</SidebarToggle>
    {#if mobileOpen}
      <SidebarLinks {links} variant="mobile" class="border-ab-blue mt-2 border-l-2 pl-3" onchoose={() => (mobileOpen = false)} />
    {/if}
  </nav>
{/if}

<!-- Desktop sidebar -->
<nav class="hidden w-56 shrink-0 md:block" aria-label="Organization navigation">
  <div class="sticky top-4">
    <a href="/{orgKey}" class="text-ab-dark-blue hover:text-ab-blue mb-4 block text-lg font-bold transition-colors">
      {orgKey}
    </a>

    {#if links.length > 0}
      <SidebarLinks {links} variant="desktop" />
    {/if}

    <!-- The account menu is the last row of the sidebar; on a phone it is in the header's slide-out menu. -->
    {#if session}
      <div class="mt-6 border-t border-gray-200 pt-4"><AccountMenu {session} placement="up" tone="light" /></div>
    {/if}
  </div>
</nav>
