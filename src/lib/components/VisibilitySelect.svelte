<script lang="ts">
  import type { Visibility } from '#generated/com-bryzek-apibuilder.ts';
  import { OFFERED_VISIBILITIES } from '#lib/utils/visibility.ts';

  /**
   * The labelled visibility control: the one place its markup, classes and options live. It offers
   * exactly OFFERED_VISIBILITIES, the values the server accepts on a write.
   */
  interface Props {
    /** The visibility shown selected. Pass the rejected submission back so a refused edit survives. */
    value?: Visibility | null | undefined;
    label?: string;
    name?: string;
    /** Defaults to `name`, which is what pairs the label with the select. */
    id?: string;
  }

  let { value, label = 'Visibility', name = 'visibility', id = name }: Props = $props();
</script>

<div>
  <label for={id} class="text-ab-dark-blue mb-1 block text-sm font-medium">{label}</label>
  <select {id} {name} class="input-field w-full rounded-lg border px-3 py-2">
    {#each OFFERED_VISIBILITIES as v (v)}
      <option value={v} selected={v === value}>{v}</option>
    {/each}
  </select>
</div>
