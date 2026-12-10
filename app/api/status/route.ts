import { NextResponse } from "next/server";
import { callDataForSeo, hasCredentials } from "@/lib/dataforseo";

export const dynamic = "force-dynamic";

// Vérifie la configuration et renvoie le solde du compte DataForSEO.
export async function GET() {
  if (!hasCredentials()) {
    return NextResponse.json({ configured: false, error: "Identifiants DataForSEO absents." });
  }
  try {
    const { result } = await callDataForSeo("/v3/appendix/user_data");
    const u = (result?.[0] ?? {}) as any;
    return NextResponse.json({
      configured: true,
      login: u.login,
      balance: u.money?.balance ?? null,
      currency: "USD",
    });
  } catch (e) {
    return NextResponse.json({ configured: true, error: (e as Error).message });
  }
}
