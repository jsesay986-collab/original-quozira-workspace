import { ProfileAvatar } from "@/components/profile-avatar";
import { Card } from "@/components/ui";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function AssignedClientUserProfiles({
  clientId,
}: {
  clientId: string;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: users, error } = await supabase.rpc(
    "list_assigned_client_user_profiles",
    { target_client_id: clientId }
  );
  if (error) throw error;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Client user profiles</h2>
        <p className="mt-1 text-sm leading-6 text-zinc-600">
          Only client users linked to companies assigned to you are shown here.
        </p>
      </div>
      {users.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600">
            No client user profiles are available for this assignment.
          </p>
        </Card>
      ) : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          {users.map((user) => (
            <li
              className="flex items-start gap-4 p-4 sm:p-5"
              key={user.profile_id}
            >
              <ProfileAvatar
                avatarPath={user.avatar_path}
                name={user.full_name}
                profileId={user.profile_id}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-zinc-950">
                  {user.full_name || user.email}
                </p>
                {user.position && (
                  <p className="mt-0.5 text-sm text-zinc-700">{user.position}</p>
                )}
                <p className="mt-1 break-all text-sm text-zinc-600">{user.email}</p>
                {user.bio && (
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-zinc-700">
                    {user.bio}
                  </p>
                )}
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  {user.phone && (
                    <div>
                      <dt className="text-xs text-zinc-500">Phone</dt>
                      <dd className="break-words text-zinc-800">{user.phone}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-zinc-500">Time zone</dt>
                    <dd className="break-words text-zinc-800">{user.timezone}</dd>
                  </div>
                </dl>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
