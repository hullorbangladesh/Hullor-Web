"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { makeI18n } from "@/lib/i18n";
import { useLandingTracking } from "@/lib/landingTrack";
import CustomHeadCode from "./CustomHeadCode";
import "@/app/lp/landing.css";

/** অর্ডারের পর ধন্যবাদ পেজ। ইভেন্ট (Purchase, বা "কনফার্মে Purchase" চালু থাকলে Lead) এখানে একবারই (event_id সহ) ফায়ার হয়; সার্ভার একই event_id দিয়ে CAPI-তেও পাঠায় (Meta ডুপ্লিকেট ধরে)। */
export default function ThanksView({ data }) {
  const { t: T, n, taka } = useMemo(() => makeI18n(data.lang), [data.lang]);
  const track = useLandingTracking(data);
  const [order, setOrder] = useState(null);
  const [number, setNumber] = useState("");

  useEffect(() => {
    document.documentElement.lang = data.lang;
    setNumber(new URLSearchParams(location.search).get("o") || "");
    let o = null;
    try { o = JSON.parse(sessionStorage.getItem("hl_lp_order") || "null"); } catch {}
    if (!o || o.slug !== data.slug) return;
    setOrder(o);
    if (!o.fired && !o.duplicate && data.tracking.events.purchase) {
      if (data.tracking.purchase_on_confirm) {
        // "কনফার্মে Purchase" চালু: এখানে শুধু Lead (ফর্ম জমা); Purchase সার্ভার পাঠাবে অ্যাডমিনে কনফার্ম করলে
        track("Lead", { content_type: "product", content_ids: [o.content_id], num_items: o.quantity || 1 }, o.event_id);
      } else {
        track("Purchase", {
          value: o.total, currency: "BDT", content_type: "product", content_ids: [o.content_id], num_items: o.quantity || 1,
          contents: [{ id: o.content_id, quantity: o.quantity || 1, item_price: o.price }], order_id: o.number,
        }, o.event_id);
      }
      try { sessionStorage.setItem("hl_lp_order", JSON.stringify({ ...o, fired: true })); } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phone = data.contact.phone || data.business.phone;
  const wa = data.contact.whatsapp;
  return (
    <div className="lp" style={{ "--accent": data.accent_color }}>
      <CustomHeadCode code={data.tracking.custom_head_code} />
      <header className="lp-top"><div className="lp-wrap lp-top-in"><span className="lp-brand"><img src="/images/logo.jpg" alt="" width="36" height="36" /><b>{data.business.name || "HULLOR"}</b></span></div></header>
      <main className="lp-thanks">
        <div className="lp-wrap lp-narrow">
          <div className="lp-check" aria-hidden="true">✓</div>
          <h1>{data.thanks.title || T("ধন্যবাদ! আপনার অর্ডার হয়েছে", "Thank you! Your order is placed")}</h1>
          <p className="lp-lead">{data.thanks.text || T("আমাদের টিম শীঘ্রই ফোন করে আপনার অর্ডার কনফার্ম করবে।", "Our team will call you shortly to confirm your order.")}</p>
          {number && <div className="lp-orderno">{T("অর্ডার নম্বর", "Order number")}: <b>{number}</b></div>}
          {order && <div className="lp-summary"><div className="lp-total"><span>{T("পরিশোধ করতে হবে (ক্যাশ অন ডেলিভারি)", "To pay (cash on delivery)")}</span><b>{taka(order.total)}</b></div></div>}
          <p className="lp-note">{T("পণ্য হাতে পেয়ে ডেলিভারি ম্যানকে টাকা দিন।", "Please pay the delivery person when you receive the product.")}</p>
          <div className="lp-actions">
            {phone && <a className="lp-cta" href={`tel:${phone}`}>📞 {T("আমাদের কল করুন", "Call us")} — {n(phone)}</a>}
            {wa && <a className="lp-cta lp-cta-ghost" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          </div>
        </div>
      </main>
      <footer className="lp-foot"><div className="lp-wrap"><p><Link href="/policy">{T("ডেলিভারি, রিটার্ন ও প্রাইভেসি নীতি", "Delivery, return & privacy policy")}</Link></p><small>© {new Date().getFullYear()} {data.business.name || "HULLOR"}</small></div></footer>
    </div>
  );
}
