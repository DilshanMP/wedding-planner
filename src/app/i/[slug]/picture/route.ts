import { linkPictureResponse } from "@/lib/data/link-preview";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return linkPictureResponse("i", (await params).slug, request);
}
