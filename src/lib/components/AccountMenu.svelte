<script lang="ts">
  import type { PublicSession } from '#lib/session.ts';
  import PanelMenu from '#lib/components/PanelMenu.svelte';
  import { displayName, initials } from '#lib/utils/account.ts';

  /**
   * The account menu: the one place the signed-in person reaches their profile and logs out
   * (rules/frontend.account.menu.mdc). It is the last row of the sidebar where the page has one,
   * the right end of the header otherwise, and the bottom of the slide-out menu on a phone.
   */
  interface Props {
    session: PublicSession;
    /** `up` at the bottom of a sidebar or the slide-out menu; `down` in the header. */
    placement: 'up' | 'down';
    /** `dark` on the blue header and slide-out menu; `light` in a sidebar. */
    tone: 'light' | 'dark';
  }

  let { session, placement, tone }: Props = $props();

  const name = $derived(displayName(session.user));
</script>

<div class="relative min-w-0">
  <PanelMenu
    menuLabel="Account"
    {placement}
    width="w-56"
    class="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors {tone === 'dark'
      ? 'text-white hover:bg-white/10'
      : 'text-ab-dark-blue hover:bg-ab-light-gray'}"
    aria-label="Account menu"
  >
    {#snippet trigger()}
      <span
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold {tone === 'dark'
          ? 'text-ab-blue bg-white'
          : 'bg-ab-blue text-white'}"
      >
        {initials(name)}
      </span>
      <span class="min-w-0 flex-1 truncate text-left">{name}</span>
    {/snippet}
    <a
      href="/account/profile"
      role="menuitem"
      tabindex="-1"
      class="hover:bg-ab-light-gray flex items-center gap-2 px-4 py-2 text-sm text-gray-700 transition-colors"
    >
      <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
        ></path>
      </svg>
      Your Profile
    </a>
    <!-- A POST form, never a link: GET /logout deliberately logs nobody out. NavMenu closes only
         after the submit has been sent, since unmounting the form inside its own click cancels it. -->
    <form method="POST" action="/logout">
      <button
        type="submit"
        role="menuitem"
        tabindex="-1"
        class="hover:bg-ab-light-gray flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 transition-colors"
      >
        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          ></path>
        </svg>
        Log out
      </button>
    </form>
  </PanelMenu>
</div>
