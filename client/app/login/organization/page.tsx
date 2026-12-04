import type { Metadata } from "next";
import { AccountLogin } from "@/components/auth/AccountLogin";

export const metadata: Metadata = {
  title: "Organization sign-in",
  referrer: "no-referrer",
};

export default function OrganizationLoginPage() {
  return <AccountLogin realm="organizational" />;
}
