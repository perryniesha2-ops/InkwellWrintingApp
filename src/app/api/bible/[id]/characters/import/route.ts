import { importDocuments } from "@/lib/bibleImport.server";

type RouteParams = { params: Promise<{ id: string }> };

/** Add characters from an uploaded document, or replace existing characters' documents. See importDocuments. */
export async function POST(req: Request, { params }: RouteParams) {
  const { id } = await params;
  return importDocuments("character", req, id);
}
