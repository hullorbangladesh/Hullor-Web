"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import { DISTRICTS, districtName } from "@/lib/districts";
import { makeI18n } from "@/lib/i18n";
import { getFb, getUtm, newEventId, useLandingTracking } from "@/lib/landingTrack";
import CustomHeadCode from "./CustomHeadCode";
import "@/app/lp/landing.css";

/* ---------- ছোট হেল্পার ---------- */
const hexDarken = (hex, amt = 0.35) => {
  const n = parseInt((hex || "#1f4a37").replace("#", ""), 16);
  const f = (v) => Math.max(0, Math.round(v * (1 - amt)));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
};

function videoEmbed(url) {
  if (!url) return null;
  const yt = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  if (yt) return { type: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0` };
  if (/facebook\.com|fb\.watch/.test(url)) return { type: "iframe", src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false` };
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { type: "file", src: url };
  return { type: "link", src: url };
}

/** সার্ভারের হিসাবের হুবহু কপি (শুধু দেখানোর জন্য; আসল দাম সার্ভার ঠিক করে) */
export function calcTotals(data, qty, district) {
  const subtotal = data.offer.price * qty;
  const bundle = data.bundles.find((b) => b.qty === qty);
  const discount = bundle ? Math.max(0, subtotal - bundle.total) : 0;
  const after = subtotal - discount;
  const d = data.delivery;
  let delivery;
  if (d.override !== null && d.override !== undefined) delivery = d.override;
  else if (after <= 0) delivery = 0;
  else if (d.free_above && after >= d.free_above) delivery = 0;
  else delivery = ["dhaka", "ঢাকা"].includes((district || "Dhaka").trim().toLowerCase()) ? d.dhaka : d.outside;
  return { subtotal, discount, delivery, total: after + delivery };
}

const ERR = {
  out_of_stock: ["দুঃখিত, এই অপশনটি স্টকে নেই।", "Sorry, this option is out of stock."],
  inactive: ["এই অফারটি আর চালু নেই।", "This offer is no longer available."],
  variant: ["সঠিক অপশন বেছে নিন।", "Please choose a valid option."],
  quantity: ["পরিমাণ সঠিক নয়।", "Invalid quantity."],
};

function Stars({ n = 5 }) {
  return <span className="lp-stars" aria-label={`${n}/5`}>{"★".repeat(n)}{"☆".repeat(5 - n)}</span>;
}

/* ---------- কাউন্টডাউন (ঐচ্ছিক) ---------- */
function Countdown({ minutes, slug, T }) {
  const [left, setLeft] = useState(null);
  useEffect(() => {
    const key = `hl_lp_cd_${slug}`;
    const tick = () => {
      let end = Number(localStorage.getItem(key) || 0);
      if (!end || end < Date.now()) { end = Date.now() + minutes * 60000; localStorage.setItem(key, String(end)); }
      setLeft(Math.max(0, end - Date.now()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [minutes, slug]);
  if (left === null) return null;
  const s = Math.floor(left / 1000);
  const parts = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((v) => String(v).padStart(2, "0"));
  return (
    <div className="lp-countdown" aria-live="off">
      <span>{T("অফার শেষ হতে বাকি", "Offer ends in")}</span>
      <b>{parts[0]}</b>:<b>{parts[1]}</b>:<b>{parts[2]}</b>
    </div>
  );
}

/* ---------- গ্যালারি ---------- */
function Gallery({ images, alt }) {
  const [i, setI] = useState(0);
  const start = useRef(null);
  if (!images.length) return <div className="lp-gallery lp-gallery-empty" />;
  const go = (x) => setI((x + images.length) % images.length);
  return (
    <div className="lp-gallery">
      <div className="lp-main"
        onTouchStart={(e) => { start.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (start.current ?? 0); if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); }}>
        <img src={images[i]} alt={alt} width="800" height="800" fetchPriority="high" draggable="false" />
        {images.length > 1 && (
          <>
            <button type="button" className="lp-garrow prev" onClick={() => go(i - 1)} aria-label="Previous">‹</button>
            <button type="button" className="lp-garrow next" onClick={() => go(i + 1)} aria-label="Next">›</button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="lp-thumbs">
          {images.map((src, idx) => (
            <button type="button" key={src + idx} className={idx === i ? "on" : ""} onClick={() => setI(idx)} aria-label={`Image ${idx + 1}`}><img src={src} alt="" loading="lazy" width="80" height="80" /></button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- অর্ডার ফর্ম ---------- */
function OrderForm({ data, T, n, taka, track, lang }) {
  const router = useRouter();
  const variants = data.product.variants;
  const firstOk = variants.find((v) => v.available) || variants[0];
  const [variantId, setVariantId] = useState(firstOk ? firstOk.id : null);
  const [qty, setQty] = useState(1);
  const [f, setF] = useState({ name: "", phone: "", district: "", address: "", note: "", website: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const attempt = useRef(newEventId());
  const { subtotal, discount, delivery, total } = useMemo(() => calcTotals(data, qty, f.district), [data, qty, f.district]);
  // জেলা না বাছা পর্যন্ত ডেলিভারি চার্জ জানা নেই (ফিক্সড চার্জ বা ফ্রি ডেলিভারি হলে জানা থাকে)
  const d = data.delivery;
  const deliveryKnown = Boolean(f.district) || (d.override !== null && d.override !== undefined) || Boolean(d.free_above && subtotal - discount >= d.free_above);
  const shownTotal = deliveryKnown ? total : subtotal - discount;
  const variant = variants.find((v) => v.id === variantId);
  const maxQty = Math.max(1, Math.min(data.max_quantity, variant ? Math.max(variant.stock, 1) : data.max_quantity));
  useEffect(() => { if (qty > maxQty) setQty(maxQty); }, [maxQty, qty]);

  const initiate = () => {
    if (started.current) return;
    started.current = true;
    if (data.tracking.events.initiate_checkout) {
      track("InitiateCheckout", { content_ids: [data.product.code], content_type: "product", value: shownTotal, currency: "BDT", num_items: qty });
    }
  };
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const hasBundles = data.bundles.length > 0;
  const options = hasBundles ? [{ qty: 1, label: T("১টি", "1 piece"), total: data.offer.price }, ...data.bundles.map((b) => ({ ...b, label: b.label || T(`${n(b.qty)}টি`, `${b.qty} pieces`) }))] : [];

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!variant || !variant.available) { setErr(T("একটি অপশন বেছে নিন (স্টকে আছে এমন)।", "Please choose an option that is in stock.")); return; }
    const phone = f.phone.replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[\s\-()]/g, "").replace(/^\+?88/, "");
    if (!/^01[3-9]\d{8}$/.test(phone)) { setErr(T("সঠিক মোবাইল নম্বর দিন (যেমন: 01XXXXXXXXX)।", "Enter a valid mobile number (e.g. 01XXXXXXXXX).")); return; }
    if (f.name.trim().length < 2) { setErr(T("আপনার নাম লিখুন।", "Please enter your name.")); return; }
    if (f.address.trim().length < 8) { setErr(T("পুরো ঠিকানা লিখুন (বাসা/রোড/এলাকা)।", "Please write your full address (house/road/area).")); return; }
    if (!f.district) {
      setErr(T("আপনার জেলা বেছে নিন।", "Please select your district."));
      document.getElementById("lp-district")?.focus();
      return;
    }
    setBusy(true);
    const { fbp, fbc } = getFb();
    try {
      const r = await api(`/landing/${data.slug}/order/`, {
        method: "POST", auth: false,
        body: {
          name: f.name.trim(), phone, district: f.district, address: f.address.trim(), note: f.note.trim(), variant_id: variantId, quantity: qty,
          event_id: attempt.current, fbp, fbc, utm: getUtm(data.slug), source_url: location.href, website: f.website,
        },
      });
      try {
        sessionStorage.setItem("hl_lp_order", JSON.stringify({
          slug: data.slug, number: r.number, total: r.total, event_id: r.event_id, content_id: r.content_id || data.product.code,
          quantity: r.quantity, name: r.name, price: data.offer.price, currency: "BDT", fired: false, duplicate: r.duplicate,
        }));
      } catch {}
      router.push(`/lp/${data.slug}/thanks?o=${encodeURIComponent(r.number || "")}`);
    } catch (er) {
      const code = er.data?.code;
      const m = ERR[code];
      setErr(m ? T(m[0], m[1]) : er.message || T("অর্ডার হয়নি, আবার চেষ্টা করুন।", "Could not place the order. Please try again."));
      setBusy(false);
    }
  };

  return (
    <form className="lp-form" id="order-form" onSubmit={submit} onFocusCapture={initiate} noValidate>
      <h2>{T("অর্ডার করতে নিচের তথ্য দিন", "Fill in your details to order")}</h2>
      <p className="lp-sub">{T("ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন।", "Cash on delivery — pay when you receive the product.")}</p>

      {variants.length > 1 && (
        <div className="lp-field">
          <label>{T("অপশন বেছে নিন", "Choose an option")}</label>
          <div className="lp-chips">
            {variants.map((v) => (
              <button type="button" key={v.id} disabled={!v.available} className={`lp-chip ${v.id === variantId ? "on" : ""}`} onClick={() => setVariantId(v.id)}>
                {v.color_hex && <i style={{ background: v.color_hex }} />}
                {[v.size, v.color].filter((x) => x && x.toLowerCase() !== "free").join(" / ") || T("স্ট্যান্ডার্ড", "Standard")}
                {!v.available && <small>{T("স্টক নেই", "Out of stock")}</small>}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="lp-field">
        <label>{T("পরিমাণ", "Quantity")}</label>
        {hasBundles ? (
          <div className="lp-bundles">
            {options.map((o) => (
              <button type="button" key={o.qty} className={`lp-bundle ${qty === o.qty ? "on" : ""}`} onClick={() => setQty(o.qty)} disabled={o.qty > maxQty}>
                <b>{o.label}</b><span>{taka(o.total)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="lp-qty">
            <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="−">−</button>
            <b>{n(qty)}</b>
            <button type="button" onClick={() => setQty(Math.min(maxQty, qty + 1))} aria-label="+">+</button>
          </div>
        )}
      </div>

      <div className="lp-field"><label htmlFor="lp-name">{T("আপনার নাম", "Your name")}</label><input id="lp-name" value={f.name} onChange={set("name")} autoComplete="name" placeholder={T("পুরো নাম", "Full name")} /></div>
      <div className="lp-field"><label htmlFor="lp-phone">{T("মোবাইল নম্বর", "Mobile number")}</label><input id="lp-phone" value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" /></div>
      <div className="lp-field">
        <label htmlFor="lp-district">{T("জেলা", "District")}</label>
        <select id="lp-district" value={f.district} onChange={set("district")} required>
          <option value="" disabled>{T("— জেলা বেছে নিন —", "— Select district —")}</option>
          {DISTRICTS.map((d) => <option key={d[0]} value={d[0]}>{districtName(d[0], lang)}</option>)}
        </select>
      </div>
      <div className="lp-field"><label htmlFor="lp-address">{T("পুরো ঠিকানা", "Full address")}</label><textarea id="lp-address" rows={3} value={f.address} onChange={set("address")} autoComplete="street-address" placeholder={T("বাসা/রোড, এলাকা, থানা", "House/road, area, thana")} /></div>
      {data.ask_note && <div className="lp-field"><label htmlFor="lp-note">{T("নোট (ঐচ্ছিক)", "Note (optional)")}</label><textarea id="lp-note" rows={2} value={f.note} onChange={set("note")} /></div>}
      {/* honeypot — মানুষ দেখে না/ভরে না */}
      <input type="text" name="website" value={f.website} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="lp-hp" />

      <div className="lp-summary">
        <div><span>{T("পণ্যের দাম", "Subtotal")}</span><b>{taka(subtotal)}</b></div>
        {discount > 0 && <div className="lp-save"><span>{T("কম্বো ছাড়", "Combo discount")}</span><b>−{taka(discount)}</b></div>}
        <div><span>{T("ডেলিভারি চার্জ", "Delivery charge")}</span><b>{deliveryKnown ? taka(delivery) : T("জেলা বেছে নিন", "Select district")}</b></div>
        <div className="lp-total"><span>{T("সর্বমোট (ক্যাশ অন ডেলিভারি)", "Total (cash on delivery)")}</span><b>{taka(shownTotal)}{!deliveryKnown && T(" + ডেলিভারি", " + delivery")}</b></div>
      </div>

      {err && <div className="lp-error" role="alert">{err}</div>}
      <button className="lp-cta lp-cta-lg" disabled={busy}>{busy ? T("অপেক্ষা করুন…", "Please wait…") : `${data.cta_text || T("অর্ডার কনফার্ম করুন", "Confirm order")} — ${taka(shownTotal)}${deliveryKnown ? "" : T(" + ডেলিভারি", " + delivery")}`}</button>
      <p className="lp-note">{T("অর্ডার করার পর আমাদের টিম ফোন করে কনফার্ম করবে।", "After you order, our team will call you to confirm.")}</p>
    </form>
  );
}

/* ---------- মূল পেজ ---------- */
export default function LandingPage({ data }) {
  const L = useMemo(() => makeI18n(data.lang), [data.lang]);
  const { t: T, n, taka } = L;
  const track = useLandingTracking(data);
  const [showBar, setShowBar] = useState(false);
  const formRef = useRef(null);
  const heroRef = useRef(null);
  const ev = data.tracking.events;

  useEffect(() => { document.documentElement.lang = data.lang; }, [data.lang]);
  useEffect(() => {
    if (ev.view_content) {
      track("ViewContent", { content_ids: [data.product.code], content_type: "product", content_name: data.product.name, value: data.offer.price, currency: "BDT" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // নিচের স্টিকি বাটন: হিরো পার হলে দেখায়, অর্ডার ফর্মে এলে লুকায়
  useEffect(() => {
    const hero = heroRef.current, form = formRef.current;
    if (!hero || !form || typeof IntersectionObserver === "undefined") return;
    let heroOut = false, formIn = false;
    const upd = () => setShowBar(heroOut && !formIn);
    const o1 = new IntersectionObserver(([e]) => { heroOut = !e.isIntersecting && e.boundingClientRect.top < 0; upd(); }, { threshold: 0 });
    const o2 = new IntersectionObserver(([e]) => { formIn = e.isIntersecting; upd(); }, { threshold: 0.05 });
    o1.observe(hero); o2.observe(form);
    return () => { o1.disconnect(); o2.disconnect(); };
  }, []);

  const images = useMemo(() => [...new Set([...(data.gallery || []), ...(data.product.images || [])].filter(Boolean))], [data]);
  const video = videoEmbed(data.video_url);
  const goOrder = () => document.getElementById("order")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const cta = data.cta_text || T("এখনই অর্ডার করুন", "Order now");
  const phone = data.contact.phone || data.business.phone;
  const wa = data.contact.whatsapp;
  const contactClick = () => { if (ev.contact) track("Contact", { content_name: data.product.name }); };
  const o = data.offer;
  const paragraphs = (data.description || "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

  return (
    <div className="lp" style={{ "--accent": data.accent_color, "--accent-dark": hexDarken(data.accent_color) }}>
      <CustomHeadCode code={data.tracking.custom_head_code} />

      <header className="lp-top">
        <div className="lp-wrap lp-top-in">
          <span className="lp-brand"><img src="/images/logo.jpg" alt="" width="36" height="36" /><b>{data.business.name || "HULLOR"}</b></span>
          {data.show_call_button && phone && <a className="lp-call" href={`tel:${phone}`} onClick={contactClick}>📞 {n(phone)}</a>}
        </div>
      </header>

      <main>
        <section className="lp-hero" ref={heroRef}>
          <div className="lp-wrap lp-hero-in">
            <Gallery images={images} alt={data.product.name} />
            <div className="lp-hero-text">
              {data.badge && <span className="lp-badge">{data.badge}</span>}
              <h1>{data.headline}</h1>
              {data.subheadline && <p className="lp-lead">{data.subheadline}</p>}
              <div className="lp-price">
                <b>{taka(o.price)}</b>
                {o.old_price && <s>{taka(o.old_price)}</s>}
                {o.discount_percent > 0 && <em>{T(`${n(o.discount_percent)}% ছাড়`, `${o.discount_percent}% OFF`)}</em>}
              </div>
              {data.stock_note && <div className="lp-stock">🔥 {data.stock_note}</div>}
              {data.countdown.enabled && <Countdown minutes={data.countdown.minutes} slug={data.slug} T={T} />}
              <button type="button" className="lp-cta" onClick={goOrder}>{cta}</button>
              <ul className="lp-trust">
                <li>🚚 {T("সারা বাংলাদেশে হোম ডেলিভারি", "Home delivery across Bangladesh")}</li>
                <li>💵 {T("ক্যাশ অন ডেলিভারি", "Cash on delivery")}</li>
              </ul>
            </div>
          </div>
        </section>

        {data.benefits.length > 0 && (
          <section className="lp-sec">
            <div className="lp-wrap">
              <h2>{T("কেন এটি নেবেন?", "Why you'll love it")}</h2>
              <div className="lp-benefits">
                {data.benefits.map((b, i) => (
                  <div key={i} className="lp-benefit"><span className="lp-tick">✓</span><div><b>{b.title}</b>{b.text && <p>{b.text}</p>}</div></div>
                ))}
              </div>
            </div>
          </section>
        )}

        {paragraphs.length > 0 && (
          <section className="lp-sec lp-alt">
            <div className="lp-wrap lp-narrow">
              <h2>{T("পণ্যের বিবরণ", "Product details")}</h2>
              {paragraphs.map((p, i) => <p key={i} className="lp-text">{p}</p>)}
            </div>
          </section>
        )}

        {video && (
          <section className="lp-sec">
            <div className="lp-wrap lp-narrow">
              {video.type === "iframe" && <div className="lp-video"><iframe src={video.src} title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen /></div>}
              {video.type === "file" && <video className="lp-video-file" src={video.src} controls playsInline preload="metadata" />}
              {video.type === "link" && <a className="lp-cta" href={video.src} target="_blank" rel="noopener noreferrer">{T("ভিডিও দেখুন", "Watch the video")}</a>}
            </div>
          </section>
        )}

        {(data.review_images.length > 0 || data.reviews.length > 0) && (
          <section className="lp-sec lp-alt">
            <div className="lp-wrap">
              <h2>{T("কাস্টমাররা কী বলছেন", "What customers say")}</h2>
              {data.review_images.length > 0 && <div className="lp-shots">{data.review_images.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}</div>}
              {data.reviews.length > 0 && (
                <div className="lp-reviews">
                  {data.reviews.map((r, i) => (
                    <figure key={i} className="lp-review"><Stars n={r.rating || 5} /><blockquote>{r.text}</blockquote><figcaption>— {r.name}</figcaption></figure>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {data.faqs.length > 0 && (
          <section className="lp-sec">
            <div className="lp-wrap lp-narrow">
              <h2>{T("সাধারণ প্রশ্ন", "Frequently asked questions")}</h2>
              {data.faqs.map((q, i) => <details key={i} className="lp-faq"><summary>{q.q}</summary><p>{q.a}</p></details>)}
            </div>
          </section>
        )}

        <section className="lp-sec lp-order" id="order" ref={formRef}>
          <div className="lp-wrap lp-narrow">
            <div className="lp-product-mini">
              {images[0] && <img src={images[0]} alt="" width="72" height="72" />}
              <div><b>{data.product.name}</b><div className="lp-price sm"><b>{taka(o.price)}</b>{o.old_price && <s>{taka(o.old_price)}</s>}</div></div>
            </div>
            <OrderForm data={data} T={T} n={n} taka={taka} track={track} lang={data.lang} />
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <b>{data.business.name || "HULLOR"}</b>
          {data.business.address && <p>{data.business.address}</p>}
          <p>
            {phone && <a href={`tel:${phone}`} onClick={contactClick}>{n(phone)}</a>}
            {wa && <> · <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" onClick={contactClick}>WhatsApp</a></>}
            {data.business.email && <> · <a href={`mailto:${data.business.email}`}>{data.business.email}</a></>}
          </p>
          <p><Link href="/policy">{T("ডেলিভারি, রিটার্ন ও প্রাইভেসি নীতি", "Delivery, return & privacy policy")}</Link></p>
          <small>© {new Date().getFullYear()} {data.business.name || "HULLOR"}</small>
        </div>
      </footer>

      <div className={`lp-bar ${showBar ? "show" : ""}`}>
        <div><small>{T("মাত্র", "Only")}</small><b>{taka(o.price)}</b></div>
        <button type="button" className="lp-cta" onClick={goOrder}>{cta}</button>
      </div>
    </div>
  );
}
