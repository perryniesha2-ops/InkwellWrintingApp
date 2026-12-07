import { StoryBiblePage } from "@/components/bible/StoryBible";

type PageProps = {
  params: Promise<{ id: string }>;
  /** ?tab=outline opens that tab; with &record=<id>, that outline record. */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function BiblePage({ params, searchParams }: PageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  return <StoryBiblePage id={id} initialTab={one(query.tab)} initialRecordId={one(query.record)} />;
}
