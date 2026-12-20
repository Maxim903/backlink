import { ImageResponse } from "next/og";
import { graph } from "@/data/graph";
import { site } from "@/data/site";

// Share image (Open Graph), generated at build time.
export const alt = `${site.name}: high-quality editorial partnerships`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  const dots = graph.nodes.filter((n) => n.influence > 12).slice(0, 60);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#F6F8FB", position: "relative", padding: 72, flexDirection: "column", justifyContent: "flex-end" }}>
        {dots.map((n) => (
          <div key={n.id} style={{
            position: "absolute",
            left: 760 + n.position[0] * 52, top: 300 - n.position[1] * 52,
            width: 6 + n.influence * 0.3, height: 6 + n.influence * 0.3, borderRadius: 999,
            background: n.influence > 45 ? "#0A9CC0" : "#8B5CF6", opacity: 0.8,
          }} />
        ))}
        <div style={{ fontSize: 40, color: "#0A6F8C", display: "flex" }}>{site.name}</div>
        <div style={{ fontSize: 66, color: "#0B1020", lineHeight: 1.08, maxWidth: 820, marginTop: 18, display: "flex" }}>
          High-quality editorial partnerships, simple and transparent
        </div>
      </div>
    ),
    size,
  );
}
