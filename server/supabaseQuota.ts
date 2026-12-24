/**
 * Server-only helper to query the officially supported Supabase Management API
 * for the project's organization plan and included file storage allowance.
 *
 * Never invents or assumes a quota: if SUPABASE_MANAGEMENT_ACCESS_TOKEN is not
 * configured, the project ref cannot be determined, or the plan limit is not
 * exposed / custom (e.g. Enterprise), returns providerQuotaAvailable: false.
 */

export interface SupabasePlanQuotaResult {
  providerQuotaAvailable: boolean;
  providerQuotaBytes: number | null;
  providerPlan: string | null;
  providerQuotaIsIncludedLimit: boolean;
  providerQuotaSource: 'supabase_management_api' | 'unavailable';
  providerQuotaNote: string;
}

const PLAN_INCLUDED_STORAGE_BYTES: Record<string, { bytes: number; isIncludedOnly: boolean; label: string }> = {
  free: {
    bytes: 1 * 1024 * 1024 * 1024, // 1 GB hard cap on Free plan
    isIncludedOnly: false,
    label: 'Free plan (1 GB hard storage limit)',
  },
  pro: {
    bytes: 100 * 1024 * 1024 * 1024, // 100 GB included storage on Pro plan
    isIncludedOnly: true,
    label: 'Pro plan (100 GB included storage allowance; overages apply if spend cap is off)',
  },
  team: {
    bytes: 100 * 1024 * 1024 * 1024, // 100 GB included storage on Team plan
    isIncludedOnly: true,
    label: 'Team plan (100 GB included storage allowance; overages apply if spend cap is off)',
  },
};

function extractProjectRef(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null;
  try {
    const parsed = new URL(supabaseUrl.trim());
    const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export async function fetchActualSupabasePlanQuota(): Promise<SupabasePlanQuotaResult> {
  const token = (process.env.SUPABASE_MANAGEMENT_ACCESS_TOKEN || '').trim();
  const projectRef =
    (process.env.SUPABASE_PROJECT_REF || '').trim() ||
    extractProjectRef(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);

  if (!token) {
    return {
      providerQuotaAvailable: false,
      providerQuotaBytes: null,
      providerPlan: null,
      providerQuotaIsIncludedLimit: false,
      providerQuotaSource: 'unavailable',
      providerQuotaNote:
        'Actual Supabase Storage Limit: Not Available. Standard Storage keys cannot read organization billing plans. Add a server-only SUPABASE_MANAGEMENT_ACCESS_TOKEN (with projects:read & organizations:read) to enable automatic plan lookup, or check Supabase Dashboard → Organization Billing.',
    };
  }

  if (!projectRef) {
    return {
      providerQuotaAvailable: false,
      providerQuotaBytes: null,
      providerPlan: null,
      providerQuotaIsIncludedLimit: false,
      providerQuotaSource: 'unavailable',
      providerQuotaNote:
        'Actual Supabase Storage Limit: Not Available. Could not determine your Supabase project reference from SUPABASE_URL.',
    };
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    let orgId: string | null = null;
    let orgSlug: string | null = null;
    let rawPlan: string | null = null;

    try {
      const projRes = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!projRes.ok) {
        return {
          providerQuotaAvailable: false,
          providerQuotaBytes: null,
          providerPlan: null,
          providerQuotaIsIncludedLimit: false,
          providerQuotaSource: 'unavailable',
          providerQuotaNote: `Actual Supabase Storage Limit: Not Available. Supabase Management API rejected project lookup (HTTP ${projRes.status}). Verify SUPABASE_MANAGEMENT_ACCESS_TOKEN permissions.`,
        };
      }

      const projectData = (await projRes.json()) as {
        organization_id?: string;
        organization_slug?: string;
      };
      orgId = typeof projectData.organization_id === 'string' ? projectData.organization_id : null;
      orgSlug = typeof projectData.organization_slug === 'string' ? projectData.organization_slug : null;

      // Prefer fetching the organization list to locate the exact org record and its plan.
      const orgsRes = await fetch('https://api.supabase.com/v1/organizations', {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (orgsRes.ok) {
        const orgs = (await orgsRes.json()) as Array<{
          id?: string;
          slug?: string;
          plan?: string;
        }>;
        const matched = Array.isArray(orgs)
          ? orgs.find((o) => (orgId && o.id === orgId) || (orgSlug && o.slug === orgSlug))
          : undefined;
        if (matched) {
          if (typeof matched.slug === 'string' && matched.slug) orgSlug = matched.slug;
          if (typeof matched.plan === 'string' && matched.plan.trim()) {
            rawPlan = matched.plan.trim().toLowerCase();
          }
        }
      }

      // If plan wasn't present on /v1/organizations, try the billing subscription endpoint when slug is known.
      if (!rawPlan && orgSlug) {
        const subRes = await fetch(
          `https://api.supabase.com/v2/organizations/${encodeURIComponent(orgSlug)}/billing/subscription`,
          {
            method: 'GET',
            headers,
            signal: controller.signal,
          }
        );
        if (subRes.ok) {
          const subData = (await subRes.json()) as {
            plan?: { id?: string; name?: string } | string;
          };
          if (typeof subData.plan === 'string') {
            rawPlan = subData.plan.trim().toLowerCase();
          } else if (subData.plan && typeof subData.plan.id === 'string') {
            rawPlan = subData.plan.id.trim().toLowerCase();
          }
        }
      }
    } finally {
      clearTimeout(timeout);
    }

    if (!rawPlan) {
      return {
        providerQuotaAvailable: false,
        providerQuotaBytes: null,
        providerPlan: null,
        providerQuotaIsIncludedLimit: false,
        providerQuotaSource: 'unavailable',
        providerQuotaNote:
          'Actual Supabase Storage Limit: Not Available. Supabase Management API did not return a plan identifier for this organization. Confirm your token includes organizations:read / billing_read permissions.',
      };
    }

    const mapped = PLAN_INCLUDED_STORAGE_BYTES[rawPlan];
    if (!mapped) {
      return {
        providerQuotaAvailable: false,
        providerQuotaBytes: null,
        providerPlan: rawPlan,
        providerQuotaIsIncludedLimit: false,
        providerQuotaSource: 'unavailable',
        providerQuotaNote: `Actual Supabase Storage Limit: Not Available. Your organization plan ("${rawPlan}") uses a custom or non-standard storage quota not exposed as a fixed byte cap.`,
      };
    }

    return {
      providerQuotaAvailable: true,
      providerQuotaBytes: mapped.bytes,
      providerPlan: rawPlan,
      providerQuotaIsIncludedLimit: mapped.isIncludedOnly,
      providerQuotaSource: 'supabase_management_api',
      providerQuotaNote: `Fetched live organization plan via Supabase Management API: ${mapped.label}. Billing metrics are averaged in GB-Hrs across your cycle — check Supabase Dashboard → Organization Billing for spend-cap status.`,
    };
  } catch {
    return {
      providerQuotaAvailable: false,
      providerQuotaBytes: null,
      providerPlan: null,
      providerQuotaIsIncludedLimit: false,
      providerQuotaSource: 'unavailable',
      providerQuotaNote:
        'Actual Supabase Storage Limit: Not Available. Could not reach the Supabase Management API (network error or timeout).',
    };
  }
}
