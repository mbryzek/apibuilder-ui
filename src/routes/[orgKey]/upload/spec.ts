/** What an uploaded file holds, when it is a JSON object: the only shape an upload batch takes. */
export function parseSpec(data: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(data);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** The application key a spec's `name` gives, for an upload that names none. */
export function appKeyFromSpec(spec: Record<string, unknown>): string | undefined {
  const name = spec['name'];
  if (typeof name !== 'string') return undefined;
  const key = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return key || undefined;
}
