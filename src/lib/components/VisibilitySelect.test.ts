// @vitest-environment happy-dom

/**
 * The visibility control every page renders: a labelled select over the offered visibilities,
 * starting on the value it is given.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mount, unmount, type ComponentProps } from 'svelte';
import VisibilitySelect from './VisibilitySelect.svelte';
import { Visibility } from '#generated/com-bryzek-apibuilder.ts';
import { OFFERED_VISIBILITIES } from '#lib/utils/visibility.ts';

let target: HTMLElement;
let component: Record<string, unknown> | undefined;

function render(props: ComponentProps<typeof VisibilitySelect>): { label: HTMLLabelElement; select: HTMLSelectElement } {
  component = mount(VisibilitySelect, { target, props });
  const label = target.querySelector('label');
  const select = target.querySelector('select');
  if (!label || !select) throw new Error('VisibilitySelect rendered no label/select pair');
  return { label, select };
}

describe('VisibilitySelect', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    target = document.createElement('div');
    document.body.append(target);
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  it('is a named control paired with its label', () => {
    const { label, select } = render({ value: Visibility.Public });

    expect(select.name).toBe('visibility');
    expect(select.id).toBe('visibility');
    expect(label.getAttribute('for')).toBe('visibility');
    expect(label.textContent?.trim()).toBe('Visibility');
  });

  it('offers exactly the offered visibilities', () => {
    const { select } = render({ value: Visibility.Organization });

    expect([...select.options].map((o) => o.value)).toEqual(OFFERED_VISIBILITIES);
  });

  it('starts on the value it is given', () => {
    const { select } = render({ value: Visibility.Public });

    expect(select.value).toBe(Visibility.Public);
  });
});
