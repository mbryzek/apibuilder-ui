<script lang="ts">
  import { page } from '$app/state';
  import { buildOrgLinks } from '#lib/utils/org-nav.ts';
  import AccountMenu from '#lib/components/AccountMenu.svelte';
  import SidebarLinks, { type SidebarLink } from '#lib/components/SidebarLinks.svelte';
  import SidebarToggle from '#lib/components/SidebarToggle.svelte';
  import type { Generator } from '#generated/com-bryzek-apibuilder-generator.ts';

  interface Props {
    orgKey: string;
    appKey: string;
    version: string;
    appName: string;
    isMember: boolean;
    isAdmin: boolean;
    generators: Generator[];
  }

  let { orgKey, appKey, version, appName, isMember, isAdmin, generators }: Props = $props();

  const session = $derived(page.data.session);

  const versionBase = $derived(`/${orgKey}/${appKey}/${version}`);

  const navLinks = $derived.by(() => {
    const items: SidebarLink[] = [];
    items.push({ href: `${versionBase}/history`, label: 'History' });
    if (isMember) {
      items.push({ href: `${versionBase}/settings`, label: 'Settings' });
    }
    items.push({ href: `${versionBase}/original`, label: 'Original', preloadOff: true });
    items.push({ href: `${versionBase}/service.json`, label: 'service.json', preloadOff: true });
    return items;
  });

  // Preload stays off: opening a client link runs the generator.
  const clientLinks: SidebarLink[] = $derived(
    generators.map((g) => ({ href: `${versionBase}/${encodeURIComponent(g.key)}`, label: g.name, preloadOff: true }))
  );

  const orgLinks = $derived(buildOrgLinks(orgKey, isMember, isAdmin));

  let mobileOpen = $state(false);
  let orgExpanded = $state(false);
</script>

<!-- Mobile nav -->
<nav class="mb-4 md:hidden" aria-label="Application navigation">
  <SidebarToggle bind:open={mobileOpen} class="text-ab-blue">Application Menu</SidebarToggle>
  {#if mobileOpen}
    <div class="border-ab-blue mt-2 border-l-2 pl-3">
      <!-- App name -->
      <a
        href={versionBase}
        class="text-ab-dark-blue hover:text-ab-blue mb-2 block text-sm font-bold transition-colors"
        onclick={() => (mobileOpen = false)}>{appName}</a
      >

      <SidebarLinks links={navLinks} variant="mobile" onchoose={() => (mobileOpen = false)} />

      {#if clientLinks.length > 0}
        <div class="mt-3 border-t border-gray-200 pt-3">
          <span class="text-ab-gray mb-1 block text-xs font-medium uppercase">Clients</span>
          <SidebarLinks links={clientLinks} variant="mobile" onchoose={() => (mobileOpen = false)} />
        </div>
      {/if}

      {#if orgLinks.length > 0}
        <div class="mt-3 border-t border-gray-200 pt-3">
          <span class="text-ab-gray mb-1 block text-xs font-medium uppercase">{orgKey}</span>
          <SidebarLinks links={orgLinks} variant="mobile" onchoose={() => (mobileOpen = false)} />
        </div>
      {/if}
    </div>
  {/if}
</nav>

<!-- Desktop sidebar -->
<nav class="hidden w-56 shrink-0 md:block" aria-label="Application navigation">
  <!-- Scrolls within the window: being sticky, a sidebar taller than the window would put its last
       clients and the account menu out of reach until the end of a long spec. -->
  <div class="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto">
    <!-- App name -->
    <a href={versionBase} class="text-ab-dark-blue hover:text-ab-blue mb-4 block truncate text-lg font-bold transition-colors">
      {appName}
    </a>

    <SidebarLinks links={navLinks} variant="desktop" />

    {#if clientLinks.length > 0}
      <div class="mt-6 border-t border-gray-200 pt-4">
        <span class="text-ab-gray mb-1 block px-3 text-xs font-medium uppercase">Clients</span>
        <SidebarLinks links={clientLinks} variant="desktop" />
      </div>
    {/if}

    <!-- Collapsible org section -->
    {#if orgLinks.length > 0}
      <div class="mt-6 border-t border-gray-200 pt-4">
        <SidebarToggle bind:open={orgExpanded} class="text-ab-dark-blue hover:text-ab-blue w-full transition-colors">{orgKey}</SidebarToggle
        >
        {#if orgExpanded}
          <SidebarLinks links={orgLinks} variant="desktop" class="mt-2" />
        {/if}
      </div>
    {/if}

    <!-- The account menu is the last row of the sidebar; on a phone it is in the header's slide-out menu. -->
    {#if session}
      <div class="mt-6 border-t border-gray-200 pt-4"><AccountMenu {session} placement="up" tone="light" /></div>
    {/if}
  </div>
</nav>
