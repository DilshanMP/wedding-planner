import { cloudEnabled } from "@/lib/supabase/client";

/**
 * The address guests' links start with. Vercel gives a deployment several
 * addresses, and all but the public one ask for a Vercel login: a guest could
 * not open the link, and chats would find no picture. So a couple planning on
 * one of those still sends the public address. Without a cloud account links
 * open only in this browser, so they keep its address.
 */
export function publicOrigin(here: string, site = process.env.NEXT_PUBLIC_SITE_URL, cloud = cloudEnabled): string {
  if (!site || !cloud) return here;
  try {
    return new URL(here).hostname.endsWith(".vercel.app") ? new URL(site).origin : here;
  } catch {
    return here;
  }
}
