// Lot 10 (AIDE-08) — résultats de la recherche instantanée (JSON), pour la
// boîte de recherche de l'équipe. Contrôles côté serveur : session complète,
// rôle d'équipe, organisation ; le terme est validé par Zod.
import { visibleEventScope } from "@/lib/event-visibility";
import { z } from "zod";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { checkRateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { runSearchAnswer } from "@/lib/search/run-search";

const querySchema = z.string().trim().min(2).max(100);

export async function GET(request: Request): Promise<Response> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return new Response(null, { status: 401 });
  // L16-SEC-02 (ADR 0044) : une recherche par frappe, limitée par compte et par adresse.
  const limited = await checkRateLimit("search", { account: auth.user.id, headers: request.headers });
  if (!limited.allowed) return rateLimitedResponse(limited);
  const parsed = querySchema.safeParse(new URL(request.url).searchParams.get("q") ?? "");
  if (!parsed.success) return Response.json({ groups: [], understood: [], neighbors: [] }, { headers: { "Cache-Control": "private, no-store" } });
  // Lot 74k : avec les groupes, ce que la phrase a laissé (« Compris : … ») et, sans résultat, les mots voisins.
  const answer = await runSearchAnswer({ organizationId: auth.user.organizationId, role: auth.user.role, scope: auth.user.role === "member" ? await visibleEventScope({ user: { id: auth.user.id, role: auth.user.role, organizationId: auth.user.organizationId } }) : null, term: parsed.data });
  return Response.json(answer, { headers: { "Cache-Control": "private, no-store" } });
}
