import type { MetadataRoute } from "next";
import { site } from "@/data/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/order", "/terms", "/legal", "/privacy"].map((p) => ({ url: `${site.url}${p}`, changeFrequency: "monthly", priority: p === "/order" ? 0.8 : p ? 0.2 : 1 }));
}
