import { recsByStatus } from "@/lib/queries";
import { PageTitle } from "@/components/ui";
import { ReviewQueue } from "@/components/review-queue";

export const dynamic = "force-dynamic";

export default async function Review() {
  const recs = await recsByStatus("pending");
  return (
    <>
      <PageTitle title="Review queue" sub="Approve routine items in bulk. Exceptions need a decision one by one." />
      <ReviewQueue recs={recs} />
    </>
  );
}
