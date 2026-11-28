<script lang="ts">
  import PendingForm from '#lib/components/PendingForm.svelte';
  import { Submission } from 'ui/submission.ts';
  import type { Organization, Membership } from '#generated/com-bryzek-apibuilder.ts';
  import { MembershipRole, MembershipStatus } from '#generated/com-bryzek-apibuilder.ts';
  import type { ApiErrorItem } from '#lib/api/error-handler.ts';
  import type { LoadError } from '#lib/api/load-error.ts';
  import LoadErrorBanner from '#lib/components/LoadErrorBanner.svelte';
  import Pagination from '#lib/components/Pagination.svelte';
  import FormErrors from '#lib/components/FormErrors.svelte';
  import { refreshAll } from '$app/navigation';
  import { applyChange, changeOf, changesOwnAccess } from './changes.ts';

  interface Props {
    data: {
      org: Organization;
      session?: { user: { id: string } } | undefined;
      isAdmin: boolean;
      memberships: Membership[];
      offset: number;
      limit: number;
      hasMore: boolean;
      pendingRequestsCount: number;
      pendingRequestsCapped: boolean;
      loadError: LoadError | null;
    };
    form: { errors?: ApiErrorItem[]; success?: boolean; invited?: string } | null;
  }

  let { data, form: formResult }: Props = $props();

  const org = $derived(data.org);

  // The add form's roles, in the generated enum's order: Member first, the default.
  const ROLE_LABELS: Record<MembershipRole, string> = {
    [MembershipRole.Member]: 'Member',
    [MembershipRole.Admin]: 'Admin'
  };
  // The load's rows, with every change a form answered since applied in place: an add, a role
  // change or a removal re-runs no load (./changes.ts). A navigation's new data resets it.
  let memberships = $derived(data.memberships);

  async function apply(answer: Record<string, unknown> | undefined): Promise<void> {
    const change = changeOf(answer);
    if (changesOwnAccess(memberships, change, data.session?.user.id)) return refreshAll();
    memberships = applyChange(memberships, change);
  }
  let confirmRemoveId = $state<string | null>(null);
  // A member's role change and removal answer the same membership: one Submission keyed by
  // membership, so either request disables every action on that row and no other row.
  const rowActions = new Submission<'role' | 'remove'>();
</script>

<svelte:head>
  <title>Members - {org.name} - API Builder</title>
</svelte:head>

<div>
  <div class="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between">
    <h1 class="text-ab-dark-blue text-2xl font-bold">Members</h1>
    {#if data.isAdmin && data.pendingRequestsCount > 0}
      <a href="/{org.key}/membership-requests" class="btn-secondary mt-3 inline-block text-center sm:mt-0">
        Pending Requests ({data.pendingRequestsCount}{data.pendingRequestsCapped ? '+' : ''})
      </a>
    {/if}
  </div>

  {#if data.loadError}
    <LoadErrorBanner error={data.loadError} />
  {/if}

  <FormErrors errors={formResult?.errors} />

  {#if formResult?.invited}
    <p class="mb-6 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" data-testid="member-invited">
      Invitation sent to {formResult.invited}
    </p>
  {/if}

  {#if data.isAdmin}
    <div class="card mb-6">
      <h2 class="text-ab-dark-blue mb-3 text-lg font-semibold">Add Member</h2>
      <PendingForm action="?/addMember" applies={apply} class="flex flex-col gap-3 sm:flex-row">
        {#snippet children(pending)}
          <input
            type="text"
            name="email_or_nickname"
            placeholder="Email, nickname or user ID"
            class="input-field flex-1 rounded-lg border px-3 py-2"
          />
          <select name="role" class="input-field rounded-lg border px-3 py-2">
            {#each Object.values(MembershipRole) as role (role)}
              <option value={role}>{ROLE_LABELS[role]}</option>
            {/each}
          </select>
          <button type="submit" class="btn-primary" disabled={pending}>
            {pending ? 'Adding…' : 'Add'}
          </button>
        {/snippet}
      </PendingForm>
    </div>
  {/if}

  {#if memberships.length > 0}
    <div class="overflow-x-auto">
      <table class="w-full text-left">
        <thead>
          <tr class="border-b border-gray-200">
            <th class="text-ab-gray pb-3 text-sm font-semibold">User</th>
            <th class="text-ab-gray pb-3 text-sm font-semibold">Role</th>
            {#if data.isAdmin}
              <th class="text-ab-gray pb-3 text-right text-sm font-semibold">Actions</th>
            {/if}
          </tr>
        </thead>
        <tbody>
          {#each memberships as membership (membership.id)}
            <tr class="border-b border-gray-100">
              <td class="py-3">
                <div class="text-ab-dark-blue font-medium">{membership.user.nickname}</div>
                <div class="text-ab-gray text-sm">{membership.user.email}</div>
                {#if membership.user.name}
                  <div class="text-ab-gray text-sm">{membership.user.name}</div>
                {/if}
              </td>
              <td class="py-3">
                <span class="text-ab-dark-gray text-sm">{membership.role}</span>
                {#if membership.status === MembershipStatus.Invited}
                  <span
                    class="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
                    data-testid="member-invited-status">Invited</span
                  >
                {/if}
              </td>
              {#if data.isAdmin}
                <td class="py-3 text-right">
                  <div class="flex justify-end gap-2">
                    {#if membership.role === MembershipRole.Admin}
                      <PendingForm action="?/revokeAdmin" submission={rowActions} key={membership.id} act="role" applies={apply}>
                        {#snippet children(pending)}
                          <input type="hidden" name="guid" value={membership.id} />
                          <button type="submit" class="text-ab-blue hover:text-ab-dark-blue text-sm" disabled={pending}>
                            {rowActions.act(membership.id) === 'role' ? 'Revoking…' : 'Revoke Admin'}
                          </button>
                        {/snippet}
                      </PendingForm>
                    {:else}
                      <PendingForm action="?/makeAdmin" submission={rowActions} key={membership.id} act="role" applies={apply}>
                        {#snippet children(pending)}
                          <input type="hidden" name="guid" value={membership.id} />
                          <button type="submit" class="text-ab-blue hover:text-ab-dark-blue text-sm" disabled={pending}>
                            {rowActions.act(membership.id) === 'role' ? 'Making admin…' : 'Make Admin'}
                          </button>
                        {/snippet}
                      </PendingForm>
                    {/if}

                    {#if confirmRemoveId === membership.id}
                      <PendingForm
                        action="?/removeMember"
                        submission={rowActions}
                        key={membership.id}
                        act="remove"
                        applies={apply}
                        onSettled={() => (confirmRemoveId = null)}
                      >
                        {#snippet children(pending)}
                          <input type="hidden" name="guid" value={membership.id} />
                          <button type="submit" class="text-sm font-semibold text-red-600 hover:text-red-800" disabled={pending}>
                            {rowActions.act(membership.id) === 'remove' ? 'Removing…' : 'Confirm Remove'}
                          </button>
                        {/snippet}
                      </PendingForm>
                      <button
                        type="button"
                        class="text-ab-gray hover:text-ab-dark-blue text-sm"
                        disabled={rowActions.pending(membership.id)}
                        onclick={() => (confirmRemoveId = null)}
                      >
                        Cancel
                      </button>
                    {:else}
                      <button
                        type="button"
                        class="text-sm text-red-600 hover:text-red-800"
                        disabled={rowActions.pending(membership.id)}
                        onclick={() => (confirmRemoveId = membership.id)}
                      >
                        Remove
                      </button>
                    {/if}
                  </div>
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if !data.loadError}
    <p class="text-ab-gray">No members found.</p>
  {/if}

  <!-- Outside the list guard on purpose: an empty page still needs its Previous link. -->
  <Pagination offset={data.offset} limit={data.limit} hasMore={data.hasMore} baseUrl="/{org.key}/members" />
</div>
