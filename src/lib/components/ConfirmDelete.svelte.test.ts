// @vitest-environment happy-dom

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mount, unmount, flushSync } from 'svelte';
import ConfirmDeleteHarness from '#lib/test-support/ConfirmDeleteHarness.svelte';
import { submitFunctions, submitFor } from '#lib/test-support/app-forms.ts';

let target: HTMLElement;
let component: Record<string, unknown> | undefined;
const props = $state({ resetKey: 'w1' });

function buttonNamed(text: string): HTMLButtonElement | undefined {
  return [...target.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
}

function openConfirm(): void {
  buttonNamed('Delete Widget')!.click();
  flushSync();
}

describe('ConfirmDelete', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    submitFunctions.length = 0;
    target = document.createElement('div');
    document.body.append(target);
    props.resetKey = 'w1';
    component = mount(ConfirmDeleteHarness, { target, props });
    flushSync();
  });

  afterEach(async () => {
    if (component) await unmount(component);
    component = undefined;
  });

  it('offers only the trigger until it is clicked', () => {
    expect(buttonNamed('Delete Widget')).toBeDefined();
    expect(buttonNamed('Yes, Delete Widget')).toBeUndefined();
    expect(target.querySelector('form')).toBeNull();
  });

  it('opens an alert holding the message, a danger submit to the action and Cancel', () => {
    openConfirm();

    const alert = target.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Are you sure you want to delete w1?');
    expect(target.querySelector('form')?.getAttribute('action')).toBe('?/delete');
    expect(buttonNamed('Yes, Delete Widget')?.type).toBe('submit');
    expect(buttonNamed('Delete Widget')).toBeUndefined();
  });

  it('closes on Cancel', () => {
    openConfirm();
    buttonNamed('Cancel')!.click();
    flushSync();

    expect(buttonNamed('Yes, Delete Widget')).toBeUndefined();
    expect(buttonNamed('Delete Widget')).toBeDefined();
  });

  it('names its verb and disables both buttons while the delete is on its way', async () => {
    openConfirm();
    const submit = submitFor(buttonNamed('Yes, Delete Widget')!);
    await submit();
    flushSync();

    expect(buttonNamed('Deleting…')?.disabled).toBe(true);
    expect(buttonNamed('Cancel')?.disabled).toBe(true);
  });

  it('closes an open confirmation when the record changes', () => {
    openConfirm();

    props.resetKey = 'w2';
    flushSync();

    expect(buttonNamed('Yes, Delete Widget')).toBeUndefined();
    expect(buttonNamed('Delete Widget')).toBeDefined();
  });

  it('stays open while the record is the same', () => {
    openConfirm();

    props.resetKey = 'w1';
    flushSync();

    expect(buttonNamed('Yes, Delete Widget')).toBeDefined();
  });
});
