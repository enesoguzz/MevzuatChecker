"use server";

import {
  addMember,
  createOrganization,
  MEMBERSHIP_ROLES,
  removeMember,
  setMemberRole,
  updateOrganization,
} from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { bool, FormInputError, runAction, str, type ActionState } from "@/server/action";
import { requirePlatformAdmin } from "@/server/session";

async function actor() {
  const session = await requirePlatformAdmin();
  return { userId: session.user.id };
}

const profile = (fd: FormData) => ({
  sector: str(fd, "sector"),
  isCriticalInfrastructure: bool(fd, "critical"),
  criticalInfrastructureSector: str(fd, "criticalSector"),
  processesPersonalData: bool(fd, "personal"),
  regulations: fd.getAll("reg").map(String),
});

function role(fd: FormData) {
  const r = str(fd, "role");
  if (!(MEMBERSHIP_ROLES as readonly string[]).includes(r)) throw new FormInputError("validation");
  return r as (typeof MEMBERSHIP_ROLES)[number];
}

export async function saveOrgAction(
  id: string | null,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  let createdId: string | null = null;
  const r = await runAction(async () => {
    if (id)
      await updateOrganization(getPrisma(), a, id, { name: str(fd, "name"), profile: profile(fd) });
    else
      createdId = (
        await createOrganization(getPrisma(), a, {
          name: str(fd, "name"),
          slug: str(fd, "slug"),
          profile: profile(fd),
        })
      ).id;
  });
  revalidatePath("/admin/kurumlar", "layout");
  if (createdId) redirect(`/admin/kurumlar/${createdId}`);
  return r;
}

export async function addMemberAction(
  orgId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(async () => {
    await addMember(getPrisma(), a, orgId, {
      email: str(fd, "email"),
      name: str(fd, "name"),
      role: role(fd),
      password: str(fd, "password") || undefined,
    });
  });
  revalidatePath(`/admin/kurumlar/${orgId}`);
  return r;
}

export async function setMemberRoleAction(
  orgId: string,
  membershipId: string,
  _prev: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(() => setMemberRole(getPrisma(), a, orgId, membershipId, role(fd)));
  revalidatePath(`/admin/kurumlar/${orgId}`);
  return r;
}

export async function removeMemberAction(
  orgId: string,
  membershipId: string,
  _prev: ActionState,
): Promise<ActionState> {
  const a = await actor();
  const r = await runAction(() => removeMember(getPrisma(), a, orgId, membershipId));
  revalidatePath(`/admin/kurumlar/${orgId}`);
  return r;
}
