import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_POST = new Set(["/api/inbox", "/api/stripe/webhook"]);

// Protège toute la console (pages + API) par une authentification Basic.
// Sans CONSOLE_PASSWORD : ouvert en développement, bloqué en production
// (pour éviter que n'importe qui dépense vos crédits DataForSEO).
export function proxy(req: NextRequest) {
  // Seules exceptions : les demandes envoyées par la vitrine (secret INBOX_SECRET) et le webhook Stripe
  // (signature Stripe). Ces routes vérifient elles-mêmes leur authentification.
  if (req.method === "POST" && PUBLIC_POST.has(req.nextUrl.pathname)) return NextResponse.next();

  const user = process.env.CONSOLE_USER || "admin";
  const password = process.env.CONSOLE_PASSWORD;

  if (!password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse(
      "Console non protégée : définissez la variable d'environnement CONSOLE_PASSWORD sur Vercel.",
      { status: 503 },
    );
  }

  const header = req.headers.get("authorization");
  if (header?.startsWith("Basic ")) {
    try {
      const [u, ...rest] = atob(header.slice(6)).split(":");
      if (u === user && rest.join(":") === password) return NextResponse.next();
    } catch {
      /* en-tête mal formé */
    }
  }

  return new NextResponse("Authentification requise.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Console backlinks", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
