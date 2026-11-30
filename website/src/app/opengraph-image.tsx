import { ImageResponse } from "next/og";

export const alt = "NSGo Iconify — Small icons. Big possibilities.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: "#f1f5ec",
        width: "100%",
        height: "100%",
        display: "flex",
        padding: "74px 86px",
        flexDirection: "column",
        color: "#1a3024",
        justifyContent: "space-between",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: "-1px",
        }}
      >
        ✳ NSGo Iconify
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 86,
          fontWeight: 700,
          letterSpacing: "-5px",
          lineHeight: 1.07,
        }}
      >
        <span>Small icons.</span>
        <span style={{ color: "#167c55" }}>Big possibilities.</span>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 23,
          color: "#657264",
          justifyContent: "space-between",
        }}
      >
        <span>Search. Collect. Create.</span>
        <span>Go · NSGo TSX · SVG</span>
      </div>
    </div>,
    size,
  );
}
