<script lang="ts">
  import CodeBlock from '#lib/components/doc/CodeBlock.svelte';
  import SectionHeading from '#lib/components/doc/SectionHeading.svelte';
</script>

<svelte:head>
  <title>Documentation - API Builder</title>
</svelte:head>

<div>
  <h1 class="text-ab-dark-blue mb-4 text-2xl font-bold">API Builder</h1>

  <p class="text-ab-dark-blue mb-8 text-lg leading-relaxed">
    Give your AI agent a structured, type-safe way to build REST APIs. Define the spec, generate the code, let the compiler verify
    correctness.
  </p>

  <!-- Step 1: Install -->
  <div class="mb-10">
    <SectionHeading badge="1">Install</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue mb-3">
        One command installs the CLI. Zero accounts: <code class="rounded bg-gray-100 px-1.5 py-0.5 text-sm">api init</code> then creates an anonymous
        org and its token.
      </p>
      <CodeBlock code="curl -fsSL https://apibuilder.org/install.sh | sh" />
    </div>
  </div>

  <!-- Step 2: Define -->
  <div class="mb-10">
    <SectionHeading badge="2">Define</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue mb-3">
        Write your API in <a href="/doc/apiJson" class="text-ab-blue hover:text-ab-dark-blue underline">api.json</a> — a flat JSON format
        with no <code class="rounded bg-gray-100 px-1.5 py-0.5 text-sm">$ref</code>, no
        <code class="rounded bg-gray-100 px-1.5 py-0.5 text-sm">oneOf</code>, no indentation ambiguity. Every field, type, and relationship
        is explicit.
      </p>
      <p class="text-ab-dark-blue text-sm">
        See the <a
          href="https://app.apibuilder.io/apicollective/apibuilder-api/latest"
          class="text-ab-blue hover:text-ab-dark-blue underline">API Builder API spec</a
        > for a real-world example.
      </p>
    </div>
  </div>

  <!-- Step 3: Generate -->
  <div class="mb-10">
    <SectionHeading badge="3">Generate</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue mb-3">
        Produce type-safe clients, server stubs, test mocks, and database schemas. Generated code is written into the directories your <code
          class="rounded bg-gray-100 px-1.5 py-0.5 text-sm">.api/config.pkl</code
        > names.
      </p>
      <CodeBlock code="api" />
      <p class="text-ab-dark-blue mt-3 text-sm">
        See <a href="/doc/generators" class="text-ab-blue hover:text-ab-dark-blue underline">all generators</a> — Scala, TypeScript, Elm, OCaml,
        and PostgreSQL.
      </p>
    </div>
  </div>

  <!-- Step 4: Verify -->
  <div class="mb-10">
    <SectionHeading badge="4">Verify</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue">
        Compile. If it builds, it's correct. The generated interfaces enforce the spec — your implementation either matches or the compiler
        tells you exactly what's wrong.
      </p>
    </div>
  </div>

  <!-- CTA -->
  <div class="mt-12 mb-8 text-center">
    <p class="text-ab-dark-blue mb-4">Get your agent started in 30 seconds.</p>
    <a href="/doc/start" class="btn-primary inline-block">Getting Started</a>
  </div>
</div>
