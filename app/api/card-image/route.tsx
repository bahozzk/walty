import { ImageResponse } from "next/og";
import { fr } from "@/lib/i18n";

function getColor(value: string | null): string {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : "#2855d9";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsedCount = Number.parseInt(searchParams.get("count") ?? "0", 10);
  const parsedTotal = Number.parseInt(searchParams.get("total") ?? "10", 10);
  const total = Math.min(Math.max(Number.isFinite(parsedTotal) ? parsedTotal : 10, 1), 20);
  const count = Math.min(Math.max(Number.isFinite(parsedCount) ? parsedCount : 0, 0), total);
  const name = (searchParams.get("name") ?? searchParams.get("brand") ?? "Walty").slice(0, 48);
  const color = getColor(searchParams.get("color"));

  const stampSize = total > 10 ? 64 : 78;

  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          backgroundColor: "#f8fafc",
          color: "#17213a",
          display: "flex",
          height: "100%",
          justifyContent: "space-between",
          padding: "52px 72px",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: "46%" }}>
          <div style={{ color, fontSize: 26, fontWeight: 700 }}>{fr.brand.name}</div>
          <div style={{ fontSize: 42, fontWeight: 700, lineHeight: 1.15 }}>{name}</div>
          <div style={{ color: "#64748b", fontSize: 24 }}>
            {count} / {total} {fr.card.stamps}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 14,
            justifyContent: "flex-end",
            width: 460,
          }}
        >
          {Array.from({ length: total }, (_, index) => (
            <div
              key={index}
              style={{
                alignItems: "center",
                backgroundColor: index < count ? color : "#e2e8f0",
                borderRadius: 9999,
                color: "#ffffff",
                display: "flex",
                fontSize: total > 10 ? 22 : 28,
                fontWeight: 700,
                height: stampSize,
                justifyContent: "center",
                width: stampSize,
              }}
            >
              {index < count ? "✓" : ""}
            </div>
          ))}
        </div>
      </div>
    ),
    { height: 628, width: 1200 },
  );
}
