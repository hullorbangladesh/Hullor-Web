"use client";
import { useCallback, useEffect, useRef } from "react";
import { API } from "@/lib/api";

/* Meta Pixel + Conversions API (শুধু ল্যান্ডিং পেজে লোড হয়)।
   ব্রাউজারের Pixel ইভেন্ট ও সার্ভারের (CAPI) ইভেন্টে একই event_id দেওয়া হয়, যাতে Meta ডুপ্লিকেট ধরে। */

export const newEventId = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}${Math.random().toString(16).slice(2)}`);
const RELAY = new Set(["PageView", "ViewContent", "InitiateCheckout", "Contact"]);   // Purchase সার্ভার নিজেই অর্ডারের সময় পাঠায়
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "ad_id", "adset_id", "campaign_id", "placement"];

const cookie = (name) => { try { return (document.cookie.split("; ").find((r) => r.startsWith(name + "=")) || "").split("=")[1] || ""; } catch { return ""; } };

/** _fbp / _fbc কুকি; fbclid থাকলে _fbc বানিয়ে সেট করে (Meta এর নিয়ম: fb.1.<সময়>.<fbclid>) */
export function getFb() {
  let fbc = cookie("_fbc");
  const fbp = cookie("_fbp");
  try {
    if (!fbc) {
      const id = new URLSearchParams(location.search).get("fbclid");
      if (id) { fbc = `fb.1.${Date.now()}.${id}`; document.cookie = `_fbc=${fbc}; max-age=${90 * 86400}; path=/; samesite=lax`; }
    }
  } catch {}
  return { fbp, fbc };
}

/** বিজ্ঞাপনের UTM/fbclid — প্রথমবার যা এসেছে সেটাই সেশনে ধরে রাখে */
export function getUtm(slug) {
  const key = `hl_lp_utm_${slug}`;
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(key) || "{}"); } catch {}
  try {
    const q = new URLSearchParams(location.search);
    UTM_KEYS.forEach((k) => { if (q.get(k) && !saved[k]) saved[k] = q.get(k).slice(0, 200); });
    sessionStorage.setItem(key, JSON.stringify(saved));
  } catch {}
  return saved;
}

function loadPixel(id) {
  if (typeof window === "undefined" || window.fbq) return;
  /* eslint-disable */
  (function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
  /* eslint-enable */
  window.fbq("init", id);
}

/** track(name, customData, eventId?) → eventId। Pixel না থাকলে কিছুই করে না। */
export function useLandingTracking(data, { pageView = true } = {}) {
  const { pixel_id: pixelId, capi } = data.tracking;
  const slug = data.slug;
  const started = useRef(false);

  const track = useCallback((name, custom = {}, eventId = newEventId()) => {
    try { if (pixelId && window.fbq) window.fbq("track", name, custom, { eventID: eventId }); } catch {}
    if (capi && RELAY.has(name)) {
      const { fbp, fbc } = getFb();
      try {
        fetch(`${API}/landing/${slug}/event/`, {
          method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
          body: JSON.stringify({ event_name: name, event_id: eventId, fbp, fbc, url: location.href, custom_data: custom }),
        }).catch(() => {});
      } catch {}
    }
    return eventId;
  }, [pixelId, capi, slug]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (pixelId) loadPixel(pixelId);
    getFb(); getUtm(slug);
    if (pageView) track("PageView");
  }, [pixelId, slug, pageView, track]);

  return track;
}
