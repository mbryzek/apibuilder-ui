---
name: apibuilder
description: Full lifecycle API development — spec authoring, validation, code generation, compiler verification, and testing using API Builder
---

# API Builder: AI Agent Skill

You are an AI agent building REST APIs. API Builder is your toolkit for defining APIs in a structured spec, generating type-safe code, and using the compiler to verify correctness.

## When to Use This Skill

Activate when:

- Building a new REST API from requirements
- Adding endpoints to an existing API
- Generating client libraries, server stubs, or test mocks
- The project has a `.api/config.pkl` file or `spec/*.json` files

## Prerequisites

1. The `api` CLI must be on your `$PATH`. Install it with `curl -fsSL https://apibuilder.org/install.sh | sh` (macOS arm64 or Linux x86_64), which puts `api` in `~/.local/bin` with the `ApiConfig.pkl` its configs amend beside it. Run the same line again to upgrade.
2. [pkl](https://pkl-lang.org/main/current/pkl-cli/index.html#installation) is on your `$PATH`: `api` evaluates `.api/config.pkl` with it.
3. A token exists at `~/.apibuilder/config`. If there is none, `api init --language typescript` (or `--language scala`) creates an anonymous org and its token, and writes a starter `.api/config.pkl` in the current directory when there is none.

## Core Workflow

### 1. Write the Spec

Create an `api.json` file in the `spec/` directory. Use this structure:

```json
{
  "name": "my-service",
  "namespace": "com.example.myservice",
  "imports": [],
  "enums": {},
  "models": {
    "error": {
      "fields": [
        { "name": "code", "type": "string" },
        { "name": "message", "type": "string" }
      ]
    },
    "user": {
      "fields": [
        { "name": "id", "type": "string" },
        { "name": "email", "type": "string" },
        { "name": "name", "type": "string", "required": false }
      ]
    },
    "user_form": {
      "fields": [
        { "name": "email", "type": "string" },
        { "name": "name", "type": "string", "required": false }
      ]
    }
  },
  "resources": {
    "user": {
      "auth": "public",
      "operations": [
        {
          "method": "GET",
          "parameters": [
            { "name": "limit", "type": "integer", "default": 25, "required": true },
            { "name": "offset", "type": "integer", "default": 0, "required": true }
          ],
          "responses": {
            "200": { "type": "[user]" }
          }
        },
        {
          "method": "GET",
          "path": "/:id",
          "responses": {
            "200": { "type": "user" },
            "404": { "type": "unit" }
          }
        },
        {
          "method": "POST",
          "body": "user_form",
          "responses": {
            "201": { "type": "user" },
            "422": { "type": "[error]" }
          }
        }
      ]
    }
  }
}
```

### Key Rules for Specs

- **Namespace**: Always define a namespace (e.g., `com.example.service`)
- **Resources**: Resource names must match a locally defined model, enum or union
- **Paths**: A resource is served at `/` plus the plural of its name (`user` → `/users`) unless it sets `path`, and every operation's `path` is appended to that: write `/:id`, not `/users/:id`
- **Body**: An operation's `body` is the type name as a string (`"body": "user_form"`), never an object
- **Responses**: Response codes are integers; `default` is refused
- **Unions**: List members under `variants` (each `{ "type": ... }` or `{ "literal": ... }`), not `types`
- **Attributes**: `attributes` is an object of name → JSON object, never an array
- **Auth**: Every operation needs an `auth` (its own or its resource's) under `play_controller`: a declared `auth_schemes` type, or `public`. A scheme an operation uses declares `attributes.controller.principal`
- **No other elements**: An element the format does not define (`annotations`, `deprecation`, ...) is refused with `Unrecognized element[...]`
- **Arrays**: Use `[type]` syntax (e.g., `[user]` for an array of users)
- **Forms**: Create `_form` models for POST/PUT request bodies
- **References**: Models ending in `_reference` must contain ONLY `{ "name": "id", "type": "string" }`
- **Parameters with defaults**: Must have `"required": true`
- **Imports**: Use `{ "uri": "https://app.apibuilder.io/org/app/latest/service.json" }`, and import a spec before naming any of its types
- **No `$ref` or `oneOf`**: api.json is flat JSON, not OpenAPI

### Available Types

Primitives: `string`, `integer`, `long`, `double`, `decimal`, `boolean`, `uuid`, `date-iso8601`, `date-time-iso8601`, `unit`, `object`, `json`

### 2. Validate

```bash
api validate spec/my-service.json
```

Fix any errors and re-validate until clean.

### 3. Generate Code

```bash
api
```

This reads `.api/config.pkl` for generator mappings, sends every spec with the request and writes the generated code. It uploads nothing: the published `latest` version is unchanged. `api publish` is what uploads, and it runs only from a clean checkout of `main` matching `origin/main`, so a spec is published after it merges.

For specific apps only:

```bash
api --app my-service
```

### 4. Compile and Verify

**This is the critical step.** Compile the generated code plus your implementation:

```bash
# Scala
sbt compile

# TypeScript
tsc --noEmit
```

If it compiles, your implementation matches the spec. If not, the compiler errors tell you exactly what's wrong — missing methods, wrong types, incorrect signatures. Fix your implementation code (not the generated code) and recompile.

### 5. Write Tests Using Generated Mocks

Generated mock clients share the same interface as real clients. Use them for testing:

```scala
// The mock client is generated — use it directly
val mockClient = new MockClient()

// Override specific behavior for your test
val service = new MyService(mockClient)
val result = service.processUser(userForm)
assert(result.email == userForm.email)
```

### 6. Iterate

If tests fail, fix your implementation and re-run. The spec is the source of truth. Generated code is trusted. You implement against the spec, not around it.

## Available Code Generators

| Generator                   | Key                                                           | Output                                                                   |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Play Client                 | `bryzek_play_client`                                          | Type-safe HTTP client with models and JSON serialization                 |
| Play Model                  | `bryzek_play_model`                                           | Standalone models with JSON serialization                                |
| Play Client (client only)   | `bryzek_play_client_only`                                     | The client without its models                                            |
| Play Controller             | `play_controller`                                             | Final controllers plus the service trait you implement for each resource |
| Play Routes                 | `play_routes`                                                 | Play routes file for the `play_controller` controllers                   |
| Play Routes (legacy layout) | `bryzek_play_routes`                                          | Play routes file pointing at `controllers.<org>.<app>`                   |
| Play ApiResult              | `play_api_result`                                             | One ApiResult type across a set of specs                                 |
| Play Mock Model             | `bryzek_play_mock_model`                                      | Factory methods for test data                                            |
| Play Mock Client            | `bryzek_play_mock_client`                                     | Mock client sharing the real client's interface                          |
| TypeScript                  | `typescript`                                                  | Full TypeScript client                                                   |
| Elm                         | `elm_v2`                                                      | Models, decoders, encoders and HTTP operations                           |
| OCaml Models                | `ocaml_models`                                                | Types with JSON encoders and decoders                                    |
| Scala DAO                   | `psql_scala`                                                  | Scala DAO classes                                                        |
| PostgreSQL DDL              | `psql_ddl`                                                    | Table definitions, indexes and constraints                               |
| Route auth                  | `scala_route_auth`, `typescript_route_auth`, `elm_route_auth` | The auth each route requires                                             |

## .api/config.pkl Format

Create `.api/config.pkl` in the project root to map generators to output directories (`api init` writes a starter):

```pkl
amends "modulepath:/api/ApiConfig.pkl"

org = "my-org"

applications = new Listing<AppGroup> {
  new {
    names { "my-service" }
    generators = new Listing<Generator> {
      new { key = "play_controller"; target = "generated/app/apibuilder" }
      new { key = "bryzek_play_client"; target = "generated/app/apibuilder" }
      new { key = "bryzek_play_mock_client"; target = "generated/test/apibuilder" }
      new { key = "play_routes"; target = "conf" }
    }
  }
}
```

`modulepath:/api/ApiConfig.pkl` resolves to the copy installed beside `api`, so the config does not depend on where the repository is checked out.

## Using Spec Data for UX Planning

The spec explicitly defines every data shape. Use it as input for UX planning:

- Read `models` to understand what data exists and its types
- Read `resources` and `operations` to understand available actions
- Read `enums` to understand constrained value sets
- Union types show every valid state a value can be in

This makes the spec the single source of truth for both API implementation AND frontend design.

## Common Errors

| Error                              | Cause                                            | Fix                                                            |
| ---------------------------------- | ------------------------------------------------ | -------------------------------------------------------------- |
| `Resource type[X] not found`       | Resource name doesn't match a local type         | Ensure the resource key matches a defined model, enum or union |
| `Response code must be an integer` | A response keyed `default` or another word       | Key every response by its HTTP status code                     |
| `Unrecognized element[type]`       | Extra `"type"` field in resource definition      | Remove the `"type"` field from resources                       |
| Type mismatch on compile           | Implementation doesn't match generated interface | Read the compiler error — it tells you the expected type       |
