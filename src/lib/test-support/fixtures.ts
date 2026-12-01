import type { Enum, Model, Operation, Resource, Service, Union } from '#generated/com-bryzek-apibuilder-spec.ts';
import { Method } from '#generated/com-bryzek-apibuilder-spec.ts';
import type { Membership, Organization } from '#generated/com-bryzek-apibuilder.ts';
import { MembershipRole, MembershipStatus, Visibility } from '#generated/com-bryzek-apibuilder.ts';

/**
 * A signed-in session, as `App.Locals` carries it.
 *
 * `user` is deliberately partial: every guard and action under test reads `user.id` and nothing
 * else, so building a whole generated `User` would state a dependency that does not exist. The
 * cast lives here once rather than in each test file.
 */
export function session(overrides: { id?: string; user?: { id: string } } = {}): NonNullable<App.Locals['session']> {
  return { id: 'sess-1', user: { id: 'user-1' }, ...overrides } as NonNullable<App.Locals['session']>;
}

/** An apibuilder service with nothing declared in it. */
export function service(overrides: Partial<Service> = {}): Service {
  return {
    name: 'test',
    organization: { key: 'test-org' },
    application: { key: 'test-app' },
    namespace: 'io.test.v0',
    version: '1.0.0',
    info: {},
    imports: [],
    enums: [],
    interfaces: [],
    unions: [],
    models: [],
    resources: [],
    attributes: {},
    auth_schemes: [],
    ...overrides
  };
}

/** An unprotected `GET`, which is what an operation is until a test says otherwise. */
export function operation(overrides: Partial<Operation> = {}): Operation {
  return {
    method: Method.Get,
    path: '/events',
    parameters: [],
    responses: [],
    attributes: {},
    content_type: 'application/json',
    ...overrides
  };
}

/** An organization visible only to its members, keyed `key`. */
export function organization(key = 'test-org', overrides: Partial<Organization> = {}): Organization {
  return {
    id: `org-${key}`,
    key,
    name: `${key} name`,
    namespace: `io.${key}`,
    visibility: Visibility.Organization,
    domains: [],
    ...overrides
  };
}

/** An active plain membership of `user-1` in the organization keyed `orgKey`. */
export function membership(orgKey = 'test-org', overrides: Partial<Membership> = {}): Membership {
  return {
    id: `m-${orgKey}`,
    user: { id: 'user-1', email: 'user-1@test.com', nickname: 'user-1' },
    organization: organization(orgKey),
    role: MembershipRole.Member,
    status: MembershipStatus.Active,
    ...overrides
  };
}

/** A model with no fields. */
export function model(name: string, overrides: Partial<Model> = {}): Model {
  return { name, plural: `${name}s`, fields: [], attributes: {}, ...overrides };
}

/** An enum with no values. */
export function enumeration(name: string, overrides: Partial<Enum> = {}): Enum {
  return { name, plural: `${name}s`, values: [], attributes: {}, ...overrides };
}

/** A union with no variants. */
export function union(name: string, overrides: Partial<Union> = {}): Union {
  return { name, plural: `${name}s`, variants: [], attributes: {}, ...overrides };
}

/** A resource of `type` holding one unprotected `GET`. */
export function resource(type: string, overrides: Partial<Resource> = {}): Resource {
  return { type, plural: `${type}s`, operations: [operation()], attributes: {}, ...overrides };
}
