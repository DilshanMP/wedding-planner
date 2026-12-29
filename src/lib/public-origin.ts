import { cloudEnabled } from "@/lib/supabase/client";

/**
 * The address guests' links start with. Vercel gives a deployment several
 * addresses, and those ending in the team's name ask for a Vercel login: a
 * guest could not open the link, and chats would find no picture. So a couple
 * planning on one of those sends the public address known when the app was
 * built. Any other address is one the couple chose, perhaps since that build,
 * so links start with it. Without a cloud account links open only in this
 * browser, so they keep its address.
 */
export function publicOrigin(here: string, site = process.env.NEXT_PUBLIC_SITE_URL, cloud = cloudEnabled, team = process.env.NEXT_PUBLIC_VERCEL_TEAM): string {
  if (!site || !cloud) return here;
  try {
    return new URL(here).hostname.endsWith(team ? `-${team}.vercel.app` : ".vercel.app") ? new URL(site).origin : here;
  } catch {
    return here;
  }
}
