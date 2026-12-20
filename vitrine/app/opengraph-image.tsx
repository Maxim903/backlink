import { ImageResponse } from "next/og";
import { graph } from "@/data/graph";
import { site } from "@/data/site";

// Image de partage (Open Graph), générée au moment de la compilation.
export const alt = `${site.name} : partenariats éditoriaux de qualité`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  const dots = graph.nodes.filter((n) => n.influence > 12).slice(0, 60);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0B1020", position: "relative", padding: 72, flexDirection: "column", justifyContent: "flex-end" }}>
        {dots.map((n) => (
          <div key={n.id} style={{
            position: "absolute",
            left: 760 + n.position[0] * 52, top: 300 - n.position[1] * 52,
            width: 6 + n.influence * 0.3, height: 6 + n.influence * 0.3, borderRadius: 999,
            background: n.influence > 45 ? "#3DE0FF" : "#8B5CF6", opacity: 0.85,
          }} />
        ))}
        <div style={{ fontSize: 40, color: "#3DE0FF", display: "flex" }}>{site.name}</div>
        <div style={{ fontSize: 66, color: "#E8ECF8", lineHeight: 1.08, maxWidth: 820, marginTop: 18, display: "flex" }}>
          Des partenariats éditoriaux de qualité, simples et transparents
        </div>
      </div>
    ),
    size,
  );
}
