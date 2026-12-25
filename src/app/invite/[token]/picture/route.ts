import { linkPictureResponse } from "@/lib/data/link-preview";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return linkPictureResponse("invite", (await params).token, request);
}
