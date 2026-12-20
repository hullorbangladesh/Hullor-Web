"use client";
import { useEffect } from "react";

/** অ্যাডমিনে পেস্ট করা অন্য পিক্সেল/GTM/GA4 স্ক্রিপ্ট — শুধু এই পেজে head এ বসে (script গুলো আবার তৈরি করে চালাতে হয়) */
export default function CustomHeadCode({ code }) {
  useEffect(() => {
    if (!code || !code.trim()) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = code;
    const added = [];
    tpl.content.childNodes.forEach((node) => {
      let el = node;
      if (node.nodeName === "SCRIPT") {
        el = document.createElement("script");
        [...node.attributes].forEach((a) => el.setAttribute(a.name, a.value));
        el.text = node.textContent;
      } else {
        el = node.cloneNode(true);
      }
      document.head.appendChild(el);
      added.push(el);
    });
    return () => added.forEach((el) => el.parentNode && el.parentNode.removeChild(el));
  }, [code]);
  return null;
}
