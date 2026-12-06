import { importDocuments } from "@/lib/bibleImport.server";

type RouteParams = { params: Promise<{ id: string }> };

/** Add world entries from an uploaded document, or replace existing entries' documents. See importDocuments. */
export async function POST(req: Request, { params }: RouteParams) {
  const { id } = await params;
  return importDocuments("world", req, id);
}
