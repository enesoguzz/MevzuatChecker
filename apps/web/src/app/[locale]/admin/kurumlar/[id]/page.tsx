import { getOrganization, MEMBERSHIP_ROLES } from "@uyumkontrol/content";
import { getPrisma } from "@uyumkontrol/db";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/action-form";
import { Field } from "@/components/admin/field";
import { OrgForm } from "@/components/admin/org-form";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { addMemberAction, removeMemberAction, setMemberRoleAction } from "../actions";

export default async function OrgDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getOrganization(getPrisma(), id);
  if (!data) notFound();
  const t = await getTranslations("Admin");
  const roleOptions = MEMBERSHIP_ROLES.map((r) => (
    <option key={r} value={r}>
      {t(`orgs.roles.${r}`)}
    </option>
  ));

  return (
    <>
      <PageHeader
        title={data.org.name}
        back={{ href: "/admin/kurumlar", label: t("orgs.title") }}
      />
      <OrgForm org={{ ...data.org, profile: data.profile }} />

      <Section title={t("orgs.members")}>
        <p className="text-sm text-muted-foreground">{t("orgs.rolesHint")}</p>
        {data.members.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("orgs.noMembers")}</p>
        ) : (
          <Table data-testid="members">
            <TableHeader>
              <TableRow>
                <TableHead>{t("orgs.memberName")}</TableHead>
                <TableHead>{t("orgs.email")}</TableHead>
                <TableHead>{t("orgs.role")}</TableHead>
                <TableHead>{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.members.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>{m.user.name}</TableCell>
                  <TableCell>{m.user.email}</TableCell>
                  <TableCell>
                    <ActionForm
                      action={setMemberRoleAction.bind(null, id, m.id)}
                      submitLabel={t("common.save")}
                      variant="outline"
                      className="flex items-center gap-2"
                    >
                      <NativeSelect
                        name="role"
                        defaultValue={m.role}
                        aria-label={t("orgs.role")}
                        className="w-40"
                      >
                        {roleOptions}
                      </NativeSelect>
                    </ActionForm>
                  </TableCell>
                  <TableCell>
                    <ActionForm
                      action={removeMemberAction.bind(null, id, m.id)}
                      submitLabel={t("orgs.remove")}
                      variant="outline"
                      confirmMessage={t("orgs.removeConfirm", { name: m.user.name })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title={t("orgs.addMember")}>
        <p className="text-sm text-muted-foreground">{t("orgs.addMemberHint")}</p>
        <ActionForm
          action={addMemberAction.bind(null, id)}
          submitLabel={t("orgs.addMember")}
          testId="add-member"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label={t("orgs.memberName")} htmlFor="m-name">
              <Input id="m-name" name="name" required minLength={2} />
            </Field>
            <Field label={t("orgs.email")} htmlFor="m-email">
              <Input id="m-email" name="email" type="email" required />
            </Field>
            <Field label={t("orgs.role")} htmlFor="m-role">
              <NativeSelect id="m-role" name="role" defaultValue="engineer">
                {roleOptions}
              </NativeSelect>
            </Field>
            <Field label={t("orgs.password")} htmlFor="m-password" hint={t("orgs.passwordHint")}>
              <Input
                id="m-password"
                name="password"
                type="text"
                autoComplete="new-password"
                minLength={12}
              />
            </Field>
          </div>
        </ActionForm>
      </Section>
    </>
  );
}
