<script lang="ts">
  import type { Snippet } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import NavMenu from 'ui/NavMenu.svelte';

  /**
   * The header and sidebar menus (the account menu, the organization switcher): a button whose
   * content ends in a chevron, opening a white panel of items. ui's `NavMenu` is the behaviour
   * (placement, flipping to fit, Escape, a click outside, choosing an item, the keyboard model);
   * this draws the panel and the chevron, and closes the menu on every navigation.
   *
   * Items are the caller's elements carrying `role="menuitem"` and `tabindex="-1"`; a form's submit
   * button is one, since NavMenu closes only after the submit has been sent.
   */
  interface Props {
    /** The accessible name of the menu itself. */
    menuLabel: string;
    /** `up` at the bottom of a sidebar or the slide-out menu; `down` in the header. */
    placement: 'up' | 'down';
    /** The button's class; the chevron is drawn after `trigger`. */
    class: string;
    /** The panel's width class. */
    width: string;
    /** The button's content, before the chevron. */
    trigger: Snippet;
    children: Snippet;
    'aria-label': string;
    title?: string | undefined;
  }

  let { menuLabel, placement, class: className, width, trigger: content, children, ...rest }: Props = $props();

  let open = $state(false);

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === 'goto') return;

    open = false;
  });
</script>

<NavMenu
  bind:open
  {...rest}
  class={className}
  menuClass="{width} rounded-lg border border-gray-100 bg-white py-1 shadow-lg"
  {menuLabel}
  align={placement === 'up' ? 'start' : 'end'}
>
  {#snippet trigger(isOpen)}
    {@render content()}
    <svg
      class="h-4 w-4 shrink-0 transition-transform {isOpen === (placement === 'down') ? 'rotate-180' : ''}"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
    </svg>
  {/snippet}
  {@render children()}
</NavMenu>
