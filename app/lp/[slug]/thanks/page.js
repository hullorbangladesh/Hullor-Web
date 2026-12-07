import { notFound } from "next/navigation";
import { serverGet } from "@/lib/api";
import ThanksView from "@/components/landing/ThanksView";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: { absolute: "Thank you" }, robots: { index: false, follow: false } };
}

export default async function Page({ params }) {
  const { slug } = await params;
  const data = await serverGet(`/landing/${encodeURIComponent(slug)}/`, 0);
  if (!data) notFound();
  return <ThanksView data={data} />;
}
