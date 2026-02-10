import type { Config, Context } from "@netlify/functions";
import { getDeployStore, getStore } from "@netlify/blobs";

function getBlobStore(context: Context) {
  const ctx = context?.deploy?.context ?? "unknown";
  if (ctx === "production") return getStore({ name: "clawguru-intel", consistency: "strong" });
  return getDeployStore("clawguru-intel");
}

function fallbackDoc() {
  const dateISO = new Date().toISOString().slice(0, 10);
  return {
    generatedAt: new Date().toISOString(),
    items: [
      {
        slug: `intel-${dateISO}-fallback-1`,
        title: "RCE hardening baseline (fallback intel)",
        summary: "Daily intel has not populated yet. Run the audit tool and apply the Pro Kit baseline.",
        severity: "WARNING",
        publishedAt: dateISO,
      },
    ],
  };
}

export default async (_req: Request, context: Context) => {
  const store = getBlobStore(context);
  const doc = (await store.get("daily", { type: "json" })) ?? fallbackDoc();

  return new Response(JSON.stringify(doc), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
};

export const config: Config = {
  path: "/api/intel",
};
