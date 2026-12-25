import type { Metadata } from "next";
import { Suspense } from "react";
import { linkMetadata } from "@/lib/link-preview";
import { InviteView } from "./invite-view";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  return linkMetadata(`/invite/${encodeURIComponent((await params).token)}`, searchParams);
}

export default function InvitePage() {
  return (
    <Suspense fallback={<main className="ea-loading" aria-busy="true"><span className="ea-loading-seal" /></main>}>
      <InviteView />
    </Suspense>
  );
}
