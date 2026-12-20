"use client";
import { usePathname } from "next/navigation";

/** সাইটের Header/Footer/কার্ট/WhatsApp বাটন ল্যান্ডিং পেজে (/lp/...) দেখায় না — ভিজিটর যেন অন্য কোথাও না যায়। */
export default function ChromeGate({ children }) {
  const path = usePathname() || "";
  return path.startsWith("/lp/") ? null : children;
}
