import type { Metadata } from "next";
import { Suspense } from "react";
import { linkMetadata } from "@/lib/data/link-preview";
import { InviteView } from "./invite-view";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  return linkMetadata("invite", (await params).token);
}

export default function InvitePage() {
  return (
    <Suspense fallback={<main className="ea-loading" aria-busy="true"><span className="ea-loading-seal" /></main>}>
      <InviteView />
    </Suspense>
  );
}
