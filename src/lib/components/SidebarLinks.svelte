<script module lang="ts">
  export interface SidebarLink {
    href: string;
    label: string;
    /** Turns off SvelteKit's hover preload, for a link whose page runs work when it is opened. */
    preloadOff?: boolean;
    /** A `+server.ts` answers this URL. The client router can match it as a page, so the browser loads it. */
    endpoint?: boolean;
  }
</script>

<script lang="ts">
  import { page } from '$app/state';

  interface Props {
    links: SidebarLink[];
    /** `mobile` is the compact list inside a collapsible menu; `desktop` the padded list of the sidebar. */
    variant: 'mobile' | 'desktop';
    /** Called when a link is followed, so a mobile menu can close behind it. */
    onchoose?: () => void;
    class?: string;
  }

  let { links, variant, onchoose, class: className = '' }: Props = $props();

  const currentPath = $derived(page.url.pathname);

  const base = $derived(variant === 'mobile' ? 'block py-1.5' : 'block rounded-md px-3 py-2');
  const active = $derived(variant === 'mobile' ? 'text-ab-blue font-semibold' : 'bg-ab-blue text-white');
  const inactive = $derived(
    variant === 'mobile' ? 'text-ab-gray hover:text-ab-dark-blue' : 'text-ab-gray hover:text-ab-dark-blue hover:bg-ab-light-gray'
  );
</script>

<ul class="space-y-1 {className}">
  {#each links as link (link.href)}
    <li>
      <a
        href={link.href}
        class="{base} text-sm font-medium transition-colors {currentPath === link.href ? active : inactive}"
        aria-current={currentPath === link.href ? 'page' : undefined}
        data-sveltekit-preload-data={link.preloadOff ? 'false' : undefined}
        data-sveltekit-reload={link.endpoint ? '' : undefined}
        onclick={() => onchoose?.()}>{link.label}</a
      >
    </li>
  {/each}
</ul>
