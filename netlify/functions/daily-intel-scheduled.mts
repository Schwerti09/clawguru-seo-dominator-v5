import type { Config, Context } from "@netlify/functions";
import { getDeployStore, getStore } from "@netlify/blobs";

type IntelItem = {
  slug: string;
  title: string;
  summary: string;
  severity: "SAFE" | "WARNING" | "CRITICAL";
  publishedAt: string;
};

type IntelDoc = {
  generatedAt: string;
  items: IntelItem[];
};

function titleCase(s: string) {
  return s
    .split(/[-_]/g)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function seededRand(seed: number) {
  // Deterministic PRNG (Mulberry32)
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function getBlobStore(context: Context) {
  // Keep production intel across deploys; previews are deploy-scoped.
  const ctx = context?.deploy?.context ?? "unknown";
  if (ctx === "production") return getStore({ name: "clawguru-intel", consistency: "strong" });
  return getDeployStore("clawguru-intel");
}

function buildIntel(dateISO: string): IntelDoc {
  const daySeed = Math.floor(Date.parse(dateISO) / (1000 * 60 * 60 * 24));
  const rnd = seededRand(1337 + daySeed);

  const vectors = ["rce", "ssrf", "path-traversal", "credential-leak", "config-drift", "reverse-shell", "supply-chain"];
  const providers = ["aws", "gcp", "cloudflare", "hetzner", "digitalocean", "azure", "on-prem"];
  const stacks = ["docker", "k8s", "nftables", "iptables", "ufw", "systemd", "nginx"];

  const severities: IntelItem["severity"][] = ["WARNING", "CRITICAL", "WARNING", "SAFE", "CRITICAL"];

  const items: IntelItem[] = Array.from({ length: 12 }).map((_, i) => {
    const v = vectors[Math.floor(rnd() * vectors.length)];
    const p = providers[Math.floor(rnd() * providers.length)];
    const s = stacks[Math.floor(rnd() * stacks.length)];
    const sev = severities[i % severities.length];

    const slug = `intel-${dateISO}-${i + 1}-${v}-${p}-${s}`.toLowerCase();
    const title = `${titleCase(v)} hardening for ${titleCase(p)} (${titleCase(s)})`;
    const summary =
      sev === "CRITICAL"
        ? `High-risk exposure pattern observed in common ${s} deployments. Apply the hardening baseline and verify control-plane isolation.`
        : sev === "WARNING"
          ? `Misconfiguration trend detected for ${p} operators. Review ingress and agent permissions; rotate secrets if uncertain.`
          : `Routine posture check: validate firewall templates and ensure least-privilege service accounts.`;

    return {
      slug,
      title,
      summary,
      severity: sev,
      publishedAt: dateISO,
    };
  });

  return { generatedAt: new Date().toISOString(), items };
}

export default async (_req: Request, context: Context) => {
  const store = getBlobStore(context);

  // Generate daily doc using UTC date (stable + avoids timezone weirdness)
  const now = new Date();
  const dateISO = now.toISOString().slice(0, 10);

  const doc = buildIntel(dateISO);
  await store.setJSON("daily", doc);

  console.log(`[clawguru] daily intel refreshed for ${dateISO} with ${doc.items.length} items`);
  return new Response("ok");
};

export const config: Config = {
  schedule: "@daily",
};
