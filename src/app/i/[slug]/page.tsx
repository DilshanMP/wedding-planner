import type { Metadata } from "next";
import { Suspense } from "react";
import { linkMetadata } from "@/lib/link-preview";
import { GuestInvitation } from "./guest-view";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  return linkMetadata(`/i/${encodeURIComponent((await params).slug)}`, searchParams);
}

export default function PublishedInvitationPage() {
  return (
    <Suspense fallback={<main className="ea-loading" aria-busy="true"><span className="ea-loading-seal" /></main>}>
      <GuestInvitation />
    </Suspense>
  );
}
