<script lang="ts">
  import CodeBlock from '#lib/components/doc/CodeBlock.svelte';
  import SectionHeading from '#lib/components/doc/SectionHeading.svelte';
</script>

<svelte:head>
  <title>Authentication - API Builder</title>
</svelte:head>

<div>
  <h1 class="text-ab-dark-blue mb-4 text-2xl font-bold">Authentication</h1>

  <p class="text-ab-dark-blue mb-8 text-lg leading-relaxed">
    Declare authentication as a first-class part of your service spec. Each operation identifies the auth scheme it requires by type, and
    code generators turn that into the matching runtime check — no JSON attributes, no string parsing, no per-controller glue.
  </p>

  <!-- Declare schemes -->
  <div class="card mb-6">
    <SectionHeading badge="1">Declare Auth Schemes on the Service</SectionHeading>
    <p class="text-ab-dark-blue mb-3">
      Add an <strong>auth_schemes</strong> array at the top level of your api.json. Each entry declares a scheme <code>type</code> that operations
      can reference. Code generators look up the type and emit the corresponding runtime helper.
    </p>
    <CodeBlock
      class="mb-4"
      code={`"auth_schemes": [
  {
    "type": "hackathon_admin",
    "description": "Tenant admin for the hackathon tenant",
    "attributes": {
      "controller": {
        "principal": "_root_.myapp.auth.AdminUser"
      }
    }
  },
  {
    "type": "session",
    "description": "Any logged-in user session",
    "attributes": {
      "controller": {
        "principal": "_root_.myapp.auth.SessionUser"
      }
    }
  }
]`}
    />
    <p class="text-ab-dark-blue mb-3 text-sm">
      The reserved value <code>public</code> cannot be used as a scheme type &mdash; it is the explicit-public marker on operations.
    </p>
    <p class="text-ab-dark-blue text-sm">
      For the Play controller generator (<code>play_controller</code>), every scheme an operation uses must name its
      <code>controller.principal</code>: the fully-qualified Scala type, rooted at <code>_root_</code>, that the scheme hands your service.
      Without it codegen fails, because the generated service trait has no type for its <code>auth</code> parameter. A scheme that needs
      more than the request lists the extra arguments in <code>controller.parameters</code>: a path or query parameter by name (<code
        >"group_key"</code
      >) or a request-body field (<code>"body.property_id"</code>).
    </p>
  </div>

  <!-- Reference on operation -->
  <div class="card mb-6">
    <SectionHeading badge="2">Reference a Scheme on an Operation</SectionHeading>
    <p class="text-ab-dark-blue mb-3">
      Set <strong>auth</strong> on the operation to one of the declared scheme types. Code generators emit the matching runtime check; the service
      method receives the authenticated caller as its first argument.
    </p>
    <CodeBlock
      code={`"resources": {
  "event": {
    "path": "/admin/events",
    "operations": [
      {
        "method": "GET",
        "auth": "hackathon_admin"
      }
    ]
  }
}`}
    />
  </div>

  <!-- Resource-level default -->
  <div class="card mb-6">
    <SectionHeading badge="3">Resource-Level Defaults &amp; Per-Operation Overrides</SectionHeading>
    <p class="text-ab-dark-blue mb-3">
      In your input api.json you can set a default <strong>auth</strong> at the resource level so every operation inherits it. API Builder materializes
      the inheritance for you &mdash; the emitted service spec carries the effective scheme on each operation directly. Generators never need
      to walk back to the resource to find the auth value.
    </p>
    <CodeBlock
      class="mb-4"
      code={`"resources": {
  "event": {
    "path": "/admin/events",
    "auth": "hackathon_admin",
    "operations": [
      { "method": "GET" },
      { "method": "POST" },
      {
        "method": "GET",
        "path": "/public-feed",
        "auth": "public"
      }
    ]
  }
}`}
    />
    <p class="text-ab-dark-blue text-sm">
      Use <code>"auth": "public"</code> to opt a single operation out of an otherwise-protected resource. The generated controller emits no auth
      check for that op.
    </p>
  </div>

  <!-- Generator output -->
  <div class="card mb-6">
    <SectionHeading badge="4">What Generators Produce</SectionHeading>
    <p class="text-ab-dark-blue mb-3">
      The Play controller generator calls <code>authorize&lt;Scheme&gt;</code> for each protected operation and passes the authenticated principal
      to your service method as its first argument:
    </p>
    <CodeBlock
      code={`def getEvents(): Action[AnyContent] = Action.async { request =>
  authorizeHackathonAdmin(request)(toUnauthorizedResult).semiflatMap { auth =>
    service.getEvents(auth).map(toGetEventsResult)
  }.merge
}`}
    />
    <p class="text-ab-dark-blue mt-3 text-sm">
      <code>authorizeHackathonAdmin</code> is yours to write, on the helpers class the generated controllers extend: the service attribute
      <code>controller.helpers</code> names it. A scheme with no matching <code>authorize&lt;Scheme&gt;</code> method, or one whose result
      is not the declared <code>principal</code>, fails to compile &mdash; an unrecognized scheme is never silently dropped to public.
    </p>
  </div>

  <!-- Key Rules -->
  <div class="card mb-6">
    <SectionHeading badge="!">Key Rules</SectionHeading>
    <ul class="text-ab-dark-blue ml-2 space-y-2">
      <li>
        <strong>Declare before reference</strong> &mdash; every <code>operation.auth</code> value (other than <code>public</code>) must
        appear in <code>service.auth_schemes</code>. Generators reject unknown references.
      </li>
      <li>
        <strong>Reserved value</strong> &mdash; <code>public</code> cannot be used as an auth_scheme type; it is the per-operation public marker.
      </li>
      <li>
        <strong>Inheritance is materialized</strong> &mdash; resource-level defaults are flattened into each operation before the spec is
        emitted, so generators only ever read <code>operation.auth</code>.
      </li>
      <li>
        <strong>Every operation declares its auth</strong> &mdash; the Play controller generator refuses an operation with no
        <code>auth</code> (its own or its resource's): declare a scheme, or <code>public</code> to mark it deliberately public. A service
        that wants a missing <code>auth</code> to mean public sets the service attribute
        <code>{`"controller": { "require_auth": false }`}</code>.
      </li>
      <li>
        <strong>Principal declared</strong> &mdash; every scheme an operation uses names its <code>controller.principal</code>.
      </li>
    </ul>
  </div>

  <!-- Resources -->
  <div class="card mb-6">
    <h2 class="text-ab-dark-blue mb-3 text-lg font-semibold">Resources</h2>
    <ul class="text-ab-dark-blue ml-2 space-y-2">
      <li>
        <a href="/doc/apiJson" class="text-ab-blue hover:text-ab-dark-blue underline">api.json specification</a>
        &mdash; Full format reference
      </li>
      <li>
        <a href="/doc/generators" class="text-ab-blue hover:text-ab-dark-blue underline">Code Generators</a>
        &mdash; How auth schemes flow through generated code
      </li>
    </ul>
  </div>

  <!-- CTA -->
  <div class="mt-12 mb-8 text-center">
    <p class="text-ab-dark-blue mb-4">Ready to declare your auth schemes?</p>
    <a href="/doc/apiJson" class="btn-primary inline-block">View api.json Format</a>
  </div>
</div>
