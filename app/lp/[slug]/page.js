import { notFound } from "next/navigation";
import { serverGet } from "@/lib/api";
import LandingPage from "@/components/landing/LandingPage";

export const dynamic = "force-dynamic";   // অফার/দাম/স্টক সবসময় ফ্রেশ

const load = (slug) => serverGet(`/landing/${encodeURIComponent(slug)}/`, 0);

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const d = await load(slug);
  if (!d) return { title: "Not found", robots: { index: false, follow: false } };
  const title = d.seo.meta_title || d.headline;
  const description = d.seo.meta_description || d.subheadline || undefined;
  return {
    title: { absolute: title }, description,
    robots: d.seo.noindex ? { index: false, follow: false } : undefined,
    openGraph: { title, description, images: d.seo.og_image ? [d.seo.og_image] : undefined, type: "website" },
  };
}

export default async function Page({ params }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  return <LandingPage data={data} />;
}
