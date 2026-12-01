import type { OrganizationForm, Visibility } from '#generated/com-bryzek-apibuilder.ts';
import { OFFERED_VISIBILITIES } from '#lib/utils/visibility.ts';
import { optionalString, requiredEnum, requiredString } from '#lib/server/form.ts';

/**
 * The organization form, read once for both of its actions (create and edit).
 *
 * `values` is what was typed, handed back with every refusal so a refused submission re-renders
 * the reader's input rather than an empty form or the saved organization.
 */
export type OrganizationFormValues = {
  name: string;
  namespace: string;
  key: string;
  visibility: Visibility | null;
};

export type OrganizationFormRead =
  { ok: true; form: OrganizationForm; values: OrganizationFormValues } | { ok: false; refusal: string; values: OrganizationFormValues };

interface Options {
  /**
   * The visibility an ABSENT field stands for. Only an absent (or blank) field defaults: a value
   * that is not one of the offered visibilities is a hand-made request and is refused, on every
   * action alike. Without a default an absent field is refused too.
   */
  visibilityWhenAbsent?: Visibility;
}

export function readOrganizationForm(formData: FormData, options: Options = {}): OrganizationFormRead {
  const name = requiredString(formData, 'name');
  const namespace = requiredString(formData, 'namespace');
  const key = optionalString(formData, 'key');
  const visibility = readVisibility(formData, options.visibilityWhenAbsent);
  const values = { name: name ?? '', namespace: namespace ?? '', key: key ?? '', visibility };

  if (!name || !namespace) {
    return { ok: false, values, refusal: 'Name and namespace are required' };
  }
  if (!visibility) {
    return { ok: false, values, refusal: 'Visibility is required' };
  }

  const form: OrganizationForm = { name, namespace, visibility };
  if (key) form.key = key;
  return { ok: true, form, values };
}

function readVisibility(formData: FormData, whenAbsent: Visibility | undefined): Visibility | null {
  if (whenAbsent && requiredString(formData, 'visibility') === null) {
    return whenAbsent;
  }
  return requiredEnum(formData, 'visibility', OFFERED_VISIBILITIES);
}
