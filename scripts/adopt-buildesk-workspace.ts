/**
 * Registers data/buildesk.sqlite as the Buildesk client workspace.
 * Safe to re-run: exits if slug `buildesk` already exists.
 *
 * Usage: npx tsx scripts/adopt-buildesk-workspace.ts
 */
import { adoptLegacyWorkspace } from "../server/platform/provision.ts";
import { getWorkspaceBySlug, listOperators, listPlans, listWorkspaces } from "../server/platform/db.ts";

const existing = getWorkspaceBySlug("buildesk");
if (existing) {
  console.log(JSON.stringify({ ok: true, already: true, workspace: existing }, null, 2));
  process.exit(0);
}

const plan = listPlans().find((item) => item.code === "enterprise")
  || listPlans().find((item) => item.code === "growth")
  || listPlans()[0];
if (!plan) {
  console.error("No plans available in platform DB.");
  process.exit(1);
}

const owner = listOperators().find((item) => item.role === "owner") || listOperators()[0];
if (!owner) {
  console.error("No platform operator found.");
  process.exit(1);
}

const result = adoptLegacyWorkspace({
  companyName: "Buildesk",
  slug: "buildesk",
  planId: plan.id,
  actorId: owner.id,
});

console.log(JSON.stringify({
  ...result,
  workspaces: listWorkspaces().map((item) => ({
    id: item.id,
    slug: item.slug,
    companyName: item.companyName,
    adminEmail: item.adminEmail,
    status: item.status,
  })),
}, null, 2));

process.exit(result.ok ? 0 : 1);
