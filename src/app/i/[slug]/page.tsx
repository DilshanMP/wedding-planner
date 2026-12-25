import type { Metadata } from "next";
import { Suspense } from "react";
import { linkMetadata } from "@/lib/data/link-preview";
import { GuestInvitation } from "./guest-view";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return linkMetadata("i", (await params).slug);
}

export default function PublishedInvitationPage() {
  return (
    <Suspense fallback={<main className="ea-loading" aria-busy="true"><span className="ea-loading-seal" /></main>}>
      <GuestInvitation />
    </Suspense>
  );
}
