<script lang="ts">
  import CodeBlock from '#lib/components/doc/CodeBlock.svelte';
  import SectionHeading from '#lib/components/doc/SectionHeading.svelte';
</script>

<svelte:head>
  <title>Code Generators - API Builder</title>
</svelte:head>

<div>
  <h1 class="text-ab-dark-blue mb-4 text-2xl font-bold">Code Generators</h1>

  <p class="text-ab-dark-blue mb-4 text-lg leading-relaxed">
    Every generator writes a few self-contained files your agent can drop into the project. No dependency resolution. No configuration. Just
    working code that the compiler can verify against your implementation.
  </p>

  <div class="card mb-8">
    <h2 class="text-ab-dark-blue mb-3 text-lg font-semibold">Design Principles</h2>
    <ul class="text-ab-dark-blue ml-2 space-y-3">
      <li>
        <strong>Self-contained output</strong> — Each generator writes the few files its job needs (a client with its models, controllers with
        their service traits), complete on their own. Drop them in and go.
      </li>
      <li>
        <strong>Minimal dependencies</strong> — Uses native framework dependencies. No extra libraries to manage.
      </li>
      <li>
        <strong>Readable output</strong> — Generated code you'd be proud to commit. Indistinguishable from hand-written.
      </li>
    </ul>
  </div>

  <!-- Generators by Language -->
  <h2 class="text-ab-dark-blue mb-6 text-xl font-bold">Available Generators</h2>

  <!-- TypeScript -->
  <div class="card mb-6">
    <SectionHeading badge="T" level={3}>TypeScript</SectionHeading>
    <div class="overflow-x-auto">
      <table class="text-ab-dark-blue w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200 text-left">
            <th class="pb-2 font-medium">Generator</th>
            <th class="pb-2 font-medium">Key</th>
            <th class="pb-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr>
            <td class="py-2 font-medium">TypeScript</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">typescript</code></td>
            <td class="py-2">Full client SDK with type definitions, API client, and error types</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">TypeScript route auth</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">typescript_route_auth</code></td>
            <td class="py-2">The auth each route requires, for TypeScript</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Scala -->
  <div class="card mb-6">
    <SectionHeading badge="S" level={3}>Scala (Play Framework)</SectionHeading>
    <div class="overflow-x-auto">
      <table class="text-ab-dark-blue w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200 text-left">
            <th class="pb-2 font-medium">Generator</th>
            <th class="pb-2 font-medium">Key</th>
            <th class="pb-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr>
            <td class="py-2 font-medium">Play Model</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_model</code></td>
            <td class="py-2">Case classes, enums, and JSON serialization</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Client</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_client</code></td>
            <td class="py-2">Type-safe HTTP client with models</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Client (client only)</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_client_only</code></td>
            <td class="py-2">The HTTP client without its models, for a spec whose models a library already ships</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Controller</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">play_controller</code></td>
            <td class="py-2">Final controller classes per resource, plus the service trait each one calls; you implement the trait</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Routes</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">play_routes</code></td>
            <td class="py-2">Play routes file entries for each operation, pointing at the <code>play_controller</code> controllers</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Routes (legacy layout)</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_routes</code></td>
            <td class="py-2">Play routes file entries pointing at <code>controllers.&lt;org&gt;.&lt;app&gt;</code></td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play ApiResult</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">play_api_result</code></td>
            <td class="py-2">One ApiResult type covering every response code across all the specs it is given</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Mock Model</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_mock_model</code></td>
            <td class="py-2">Factory methods for generating test data</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Play Mock Client</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">bryzek_play_mock_client</code></td>
            <td class="py-2">Mock client for testing without HTTP</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Scala route auth</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">scala_route_auth</code></td>
            <td class="py-2">The auth scheme vocabulary of the spec, for Scala</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Elm -->
  <div class="card mb-6">
    <SectionHeading badge="E" level={3}>Elm</SectionHeading>
    <div class="overflow-x-auto">
      <table class="text-ab-dark-blue w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200 text-left">
            <th class="pb-2 font-medium">Generator</th>
            <th class="pb-2 font-medium">Key</th>
            <th class="pb-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr>
            <td class="py-2 font-medium">Elm</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">elm_v2</code></td>
            <td class="py-2">Fully typed models, decoders, encoders, and HTTP operations</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">Elm route auth</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">elm_route_auth</code></td>
            <td class="py-2">The auth each route requires, for Elm</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- PostgreSQL -->
  <div class="card mb-6">
    <SectionHeading badge="&#9881;" level={3}>PostgreSQL</SectionHeading>
    <div class="overflow-x-auto">
      <table class="text-ab-dark-blue w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200 text-left">
            <th class="pb-2 font-medium">Generator</th>
            <th class="pb-2 font-medium">Key</th>
            <th class="pb-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr>
            <td class="py-2 font-medium">Scala DAO</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">psql_scala</code></td>
            <td class="py-2">Scala DAO classes with type-safe queries and CRUD operations</td>
          </tr>
          <tr>
            <td class="py-2 font-medium">DDL</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">psql_ddl</code></td>
            <td class="py-2">PostgreSQL table definitions, indexes, and constraints</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- OCaml -->
  <div class="card mb-6">
    <SectionHeading badge="O" level={3}>OCaml</SectionHeading>
    <div class="overflow-x-auto">
      <table class="text-ab-dark-blue w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200 text-left">
            <th class="pb-2 font-medium">Generator</th>
            <th class="pb-2 font-medium">Key</th>
            <th class="pb-2 font-medium">Description</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr>
            <td class="py-2 font-medium">OCaml Models</td>
            <td class="py-2"><code class="rounded bg-gray-100 px-1.5 py-0.5 text-xs">ocaml_models</code></td>
            <td class="py-2">Types with JSON encoders and decoders</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Config Example -->
  <div class="card mb-8">
    <h2 class="text-ab-dark-blue mb-3 text-lg font-semibold">Using Generators in .api/config.pkl</h2>
    <p class="text-ab-dark-blue mb-3 text-sm">
      Reference generators by their key in your <code class="rounded bg-gray-100 px-1.5 py-0.5">.api/config.pkl</code> file, mapping each to the
      output directory where generated files should be written:
    </p>
    <CodeBlock
      code={`amends "modulepath:/api/ApiConfig.pkl"

org = "myorg"

applications = new Listing<AppGroup> {
  new {
    names { "my-api" }
    generators = new Listing<Generator> {
      new { key = "typescript"; target = "./src/generated" }
      new { key = "bryzek_play_client"; target = "generated/app/apibuilder" }
      new { key = "bryzek_play_mock_client"; target = "generated/test/apibuilder" }
      new { key = "play_controller"; target = "generated/app/apibuilder" }
      new { key = "play_routes"; target = "conf" }
    }
  }
}`}
    />
  </div>

  <!-- Scala-specific docs -->
  <div class="card mb-6">
    <h2 class="text-ab-dark-blue mb-3 text-lg font-semibold">Scala / Play Framework Docs</h2>
    <ul class="text-ab-dark-blue ml-2 space-y-1">
      <li><a href="/doc/playRoutesFile" class="text-ab-blue hover:text-ab-dark-blue underline">Play routes file generation</a></li>
      <li><a href="/doc/playUnionTypes" class="text-ab-blue hover:text-ab-dark-blue underline">Play union type handling</a></li>
    </ul>
  </div>

  <!-- CTA -->
  <div class="mt-12 mb-8 text-center">
    <p class="text-ab-dark-blue mb-4">Ready to generate code?</p>
    <a href="/doc/start" class="btn-primary inline-block">Getting Started</a>
  </div>
</div>
