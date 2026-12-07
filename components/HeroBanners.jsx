"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "./Providers";
import { IconChevron } from "./Icons";

/** বাটন ঐচ্ছিক: button_text খালি থাকলে কিছুই দেখায় না। link খালি থাকলে বাটন /shop এ যায়। */
function Cta({ b, tab = 0 }) {
  if (!b.button_text) return null;
  return <Link href={b.link || "/shop"} className="hb-btn" tabIndex={tab}>{b.button_text}</Link>;
}

function Pic({ b, tab = 0, eager = false }) {
  const { t } = useI18n();
  const img = <img src={b.image} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable="false" />;
  return b.link
    ? <Link href={b.link} className="hb-img" tabIndex={tab} aria-label={t("ব্যানার", "Banner")}>{img}</Link>
    : <div className="hb-img">{img}</div>;
}

/**
 * হোমপেজ ব্যানার (ডেস্কটপ/ট্যাব): বামে আয়তাকার (2:1) স্লাইডার, ডানে একক বর্গ (1:1) ছবি।
 * মোবাইলে শুধু আয়তাকার স্লাইডার। স্লাইডারের তীর শুধু hover করলে আসে; ডট ও স্বাইপ আছে।
 */
export default function HeroBanners({ slider = [], square = null }) {
  const { t, n } = useI18n();
  const count = slider.length;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);
  const go = useCallback((x) => setI(((x % count) + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused) return;
    const id = setInterval(() => setI((x) => (x + 1) % count), 5500);
    return () => clearInterval(id);
  }, [count, paused]);

  if (!count && !square) return null;
  const layout = count && square ? "two" : count ? "solo" : "only-square";

  return (
    <section className="container hb">
      <div className={`hb-grid ${layout}`}>
        {count > 0 && (
          <div
            className="hb-slider"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onTouchStart={(e) => { touch.current = e.touches[0].clientX; setPaused(true); }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
              if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
              touch.current = null; setPaused(false);
            }}
          >
            <div className="hb-track" style={{ transform: `translateX(-${i * 100}%)` }}>
              {slider.map((b, idx) => (
                <div className="hb-slide" key={b.id} aria-hidden={idx !== i}>
                  <Pic b={b} tab={idx === i ? 0 : -1} eager={idx === 0} />
                  <Cta b={b} tab={idx === i ? 0 : -1} />
                </div>
              ))}
            </div>
            {count > 1 && (
              <>
                <button type="button" className="hb-arrow prev" onClick={() => go(i - 1)} aria-label={t("আগের ব্যানার", "Previous banner")}><IconChevron size={22} /></button>
                <button type="button" className="hb-arrow next" onClick={() => go(i + 1)} aria-label={t("পরের ব্যানার", "Next banner")}><IconChevron size={22} /></button>
                <div className="hb-dots">
                  {slider.map((b, idx) => (
                    <button key={b.id} type="button" className={idx === i ? "on" : ""} onClick={() => go(idx)} aria-label={t(`ব্যানার ${n(idx + 1)}`, `Banner ${idx + 1}`)} />
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {square && (
          <div className="hb-square">
            <Pic b={square} eager />
            <Cta b={square} />
          </div>
        )}
      </div>
    </section>
  );
}
