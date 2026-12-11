import { redirect } from "next/navigation";

export const metadata = {
  title: "Accept invitation | Quozira Workspace",
};

export default function AcceptInvitePage() {
  redirect("/auth/link-error");
}
