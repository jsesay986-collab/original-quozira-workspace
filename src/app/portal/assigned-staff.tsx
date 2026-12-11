import { ProfileAvatar } from "@/components/profile-avatar";
import { Card } from "@/components/ui";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type AssignedStaff = {
  client_id: string;
  profile_id: string;
  full_name: string | null;
  avatar_path: string | null;
  position: string | null;
  email: string | null;
  phone: string | null;
};

export async function AssignedStaff({ clientId }: { clientId: string }) {
  const supabase = await createSupabaseServerClient();
  const [staffResult, contactResult] = await Promise.all([
    supabase.rpc("list_client_assigned_staff"),
    supabase.rpc("list_client_assigned_staff_contact"),
  ]);
  if (staffResult.error) throw staffResult.error;
  if (contactResult.error) throw contactResult.error;

  const contactByProfileId = new Map(
    contactResult.data
      .filter((contact) => contact.client_id === clientId)
      .map((contact) => [contact.profile_id, contact])
  );
  const staff: AssignedStaff[] = staffResult.data
    .filter((person) => person.client_id === clientId)
    .map((person) => ({
      ...person,
      email: contactByProfileId.get(person.profile_id)?.email ?? null,
      phone: contactByProfileId.get(person.profile_id)?.phone ?? null,
    }));

  return (
    <section aria-labelledby="assigned-staff-heading" className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold" id="assigned-staff-heading">
          Your Quozira team
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          These are the staff assigned to your company.
        </p>
      </div>
      {staff.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">
            No staff members are currently assigned to your company.
          </p>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {staff.map((person) => (
            <li
              className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-4"
              key={`${person.client_id}:${person.profile_id}`}
            >
              <ProfileAvatar
                avatarPath={person.avatar_path}
                name={person.full_name}
                profileId={person.profile_id}
                size={56}
              />
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-950">
                  {person.full_name || "Quozira team member"}
                </p>
                {person.position && (
                  <p className="mt-0.5 text-sm text-slate-700">
                    {person.position}
                  </p>
                )}
                {person.email && (
                  <a
                    className="mt-2 block break-all text-sm text-[var(--brand-blue)] underline"
                    href={`mailto:${person.email}`}
                  >
                    {person.email}
                  </a>
                )}
                {person.phone && (
                  <a
                    className="mt-1 block text-sm text-[var(--brand-blue)] underline"
                    href={`tel:${person.phone}`}
                  >
                    {person.phone}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
