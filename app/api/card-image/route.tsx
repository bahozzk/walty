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
  const name = (searchParams.get("name")?.trim() || searchParams.get("brand")?.trim() || "Walty").slice(0, 48);
  const color = getColor(searchParams.get("color"));

  const stampSize = total > 10 ? 64 : 78;
  const iconSize = total > 10 ? 28 : 34;
  // 5 columns cleanly wrap both <=10 stamps (78px) and 11..20 stamps (64px) with 14px gap.
  const stampGridWidth = total > 10 ? 390 : 460;

  try {
    const image = new ImageResponse(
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
            <div style={{ color, display: "flex", fontSize: 26, fontWeight: 700 }}>
              {fr.brand.name}
            </div>
            <div style={{ display: "flex", fontSize: 42, fontWeight: 700, lineHeight: 1.15 }}>
              {name}
            </div>
            <div style={{ color: "#64748b", display: "flex", fontSize: 24 }}>
              {`${count} / ${total} ${fr.card.stamps}`}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 14,
              justifyContent: "flex-end",
              width: stampGridWidth,
            }}
          >
            {Array.from({ length: total }, (_, index) => (
              <div
                key={index}
                style={{
                  alignItems: "center",
                  backgroundColor: index < count ? color : "#e2e8f0",
                  borderRadius: 9999,
                  display: "flex",
                  height: stampSize,
                  justifyContent: "center",
                  width: stampSize,
                }}
              >
                {index < count ? (
                  <svg
                    width={iconSize}
                    height={iconSize}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ),
      {
        height: 628,
        width: 1200,
        headers: {
          "cache-control": "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
        },
      },
    );

    const body = await image.arrayBuffer();
    return new Response(body, { headers: image.headers });
  } catch (error) {
    console.error("Failed to render loyalty card image.", error);
    return new Response("Failed to generate card image.", { status: 500 });
  }
}
