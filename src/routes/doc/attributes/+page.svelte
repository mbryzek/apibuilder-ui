<script lang="ts">
  import CodeBlock from '#lib/components/doc/CodeBlock.svelte';
  import SectionHeading from '#lib/components/doc/SectionHeading.svelte';
</script>

<svelte:head>
  <title>Attributes - API Builder</title>
</svelte:head>

<div>
  <h1 class="text-ab-dark-blue mb-4 text-2xl font-bold">Attributes</h1>

  <p class="text-ab-dark-blue mb-8 text-lg leading-relaxed">
    Attributes customize what a generator produces. They come from two places: the spec itself, and the generator entries in your
    <code class="rounded bg-gray-100 px-1.5 py-0.5">.api/config.pkl</code>.
  </p>

  <!-- In the spec -->
  <div class="mb-10">
    <SectionHeading badge="1">In the Spec</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue mb-3">
        Every declaration in api.json takes an <code class="rounded bg-gray-100 px-1.5 py-0.5">attributes</code> object: each key is an
        attribute name and each value is a JSON object. A generator reads the attributes it knows and ignores the rest. For example, the
        Play controller generator reads the service-level <code class="rounded bg-gray-100 px-1.5 py-0.5">controller</code> attribute:
      </p>
      <CodeBlock
        class="mb-3"
        code={`"attributes": {
  "controller": {
    "helpers": "myapp.controllers.MyControllerHelpers",
    "require_auth": true
  }
}`}
      />
      <p class="text-ab-dark-blue text-sm">
        See <a href="/doc/apiJson#attribute" class="text-ab-blue hover:text-ab-dark-blue underline">Attribute declaration</a> for the format
        and <a href="/doc/auth" class="text-ab-blue hover:text-ab-dark-blue underline">Authentication</a> for the attributes an auth scheme carries.
      </p>
    </div>
  </div>

  <!-- In the config -->
  <div class="mb-10">
    <SectionHeading badge="2">In .api/config.pkl</SectionHeading>
    <div class="card">
      <p class="text-ab-dark-blue mb-3">
        An application group's <code class="rounded bg-gray-100 px-1.5 py-0.5">attributes</code> are sent to each of its generators, and a
        generator entry's own <code class="rounded bg-gray-100 px-1.5 py-0.5">attributes</code> are laid over them, key by key, for that
        generator alone. <code class="rounded bg-gray-100 px-1.5 py-0.5">filter</code> is reserved: set the group's
        <code class="rounded bg-gray-100 px-1.5 py-0.5">filter</code> field instead.
      </p>
      <CodeBlock
        code={`applications = new Listing<AppGroup> {
  new {
    names { "my-api" }
    generators = module.singleGenerator("elm_v2", "./src")
    attributes = new Mapping<String, Any> {
      ["http_request_params_global_variable"] = "community_id"
    }
  }
}`}
      />
    </div>
  </div>

  <!-- CTA -->
  <div class="mt-12 mb-8 text-center">
    <p class="text-ab-dark-blue mb-4">See which generators read them.</p>
    <a href="/doc/generators" class="btn-primary inline-block">View Generators</a>
  </div>
</div>
