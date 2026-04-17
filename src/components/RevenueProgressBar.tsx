import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, X, PartyPopper } from "lucide-react";

type Brand = {
  id: string;
  name: string;
  signup_target: number | null;
};

const MILESTONES = [100, 250, 500, 1000];

function milestoneKey(brandId: string, n: number) {
  return `${brandId}-${n}`;
}

function MiniBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  const filled = Math.round(pct * 10);
  const empty = 10 - filled;
  return (
    <span className="font-mono text-xs tracking-tighter" aria-hidden>
      <span style={{ color: "#3ab4d4" }}>{"█".repeat(filled)}</span>
      <span className="text-muted-foreground/40">{"░".repeat(empty)}</span>
    </span>
  );
}

export default function RevenueProgressBar() {
  const { user } = useAuth();

  const [brands, setBrands] = useState<Brand[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ brandName: string; milestone: number } | null>(null);

  const prevCountRef = useRef<Record<string, number>>({});
  const celebratedRef = useRef<Set<string>>(new Set());

  const getCelebrated = useCallback(() => {
    const raw = user?.user_metadata?.milestones_celebrated as string[] | undefined;
    return new Set<string>(raw ?? []);
  }, [user]);

  const persistCelebrated = useCallback(
    async (key: string) => {
      const current = getCelebrated();
      current.add(key);
      const arr = Array.from(current);
      try {
        await supabase.auth.updateUser({ data: { milestones_celebrated: arr } });
      } catch {
        // non-critical
      }
      celebratedRef.current = current;
    },
    [getCelebrated]
  );

  const checkMilestones = useCallback(
    (brandId: string, newCount: number) => {
      const brandName = brands.find((b) => b.id === brandId)?.name ?? "your brand";
      for (const m of MILESTONES) {
        const key = milestoneKey(brandId, m);
        if (
          newCount >= m &&
          (prevCountRef.current[brandId] ?? 0) < m &&
          !celebratedRef.current.has(key)
        ) {
          celebratedRef.current.add(key);
          setBanner({ brandName, milestone: m });
          persistCelebrated(key);
          break;
        }
      }
    },
    [brands, persistCelebrated]
  );

  const fetchCounts = useCallback(
    async (brandIds: string[]) => {
      if (brandIds.length === 0) return;
      const { data } = await supabase
        .from("leads")
        .select("brand_id")
        .in("brand_id", brandIds)
        .eq("status", "CONV");

      const newCounts: Record<string, number> = {};
      brandIds.forEach((id) => { newCounts[id] = 0; });
      (data ?? []).forEach((row) => {
        if (row.brand_id) newCounts[row.brand_id] = (newCounts[row.brand_id] || 0) + 1;
      });

      newCounts && Object.entries(newCounts).forEach(([brandId, count]) => {
        checkMilestones(brandId, count);
      });
      prevCountRef.current = newCounts;
      setCounts(newCounts);
    },
    [checkMilestones]
  );

  useEffect(() => {
    if (!user) return;
    celebratedRef.current = getCelebrated();
  }, [user, getCelebrated]);

  useEffect(() => {
    async function init() {
      const { data: brandsData } = await supabase
        .from("brands")
        .select("id, name, signup_target")
        .order("name");

      const brandList: Brand[] = (brandsData ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        signup_target: b.signup_target,
      }));
      setBrands(brandList);

      if (brandList.length === 0) return;

      const { data: activeCampaigns } = await supabase
        .from("campaigns")
        .select("brand_id")
        .eq("status", "active")
        .limit(1);

      const activeBrandId = activeCampaigns?.[0]?.brand_id ?? brandList[0].id;
      setSelectedBrandId(activeBrandId);

      await fetchCounts(brandList.map((b) => b.id));
    }
    init();
  }, [fetchCounts]);

  useEffect(() => {
    if (brands.length === 0) return;
    const brandIds = brands.map((b) => b.id);

    const channel = supabase
      .channel("revenue-progress-leads")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads" },
        () => {
          fetchCounts(brandIds);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [brands, fetchCounts]);

  if (brands.length === 0 || selectedBrandId === null) return null;

  const brand = brands.find((b) => b.id === selectedBrandId) ?? brands[0];
  const count = counts[brand.id] ?? 0;
  const target = brand.signup_target ?? 0;
  const pct = target > 0 ? Math.round((count / target) * 100) : 0;

  return (
    <>
      {/* ── Milestone banner ─────────────────────────────────────────── */}
      {banner && (
        <div
          className="fixed top-0 left-0 right-0 z-[100] flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-white"
          style={{ background: "linear-gradient(90deg, #0d4f6b 0%, #1a7a9e 100%)" }}
        >
          <div className="flex items-center gap-2">
            <PartyPopper className="w-4 h-4 shrink-0" />
            <span>
              You just hit {banner.milestone.toLocaleString()} signups for{" "}
              <strong>{banner.brandName}</strong>. Keep going.
            </span>
          </div>
          <button
            onClick={() => setBanner(null)}
            className="shrink-0 hover:opacity-70 transition-opacity"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Progress widget ──────────────────────────────────────────── */}
      <div className="ml-auto flex items-center gap-2 shrink-0">
        {/* Brand selector - only show if multiple brands */}
        {brands.length > 1 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-1 text-xs font-semibold text-foreground hover:text-primary transition-colors"
                data-testid="dropdown-revenue-brand"
              >
                {brand.name}
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[140px]">
              {brands.map((b) => (
                <DropdownMenuItem
                  key={b.id}
                  onClick={() => setSelectedBrandId(b.id)}
                  className={b.id === selectedBrandId ? "font-semibold text-primary" : ""}
                  data-testid={`dropdown-item-brand-${b.id}`}
                >
                  {b.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <span className="text-xs font-semibold text-foreground">{brand.name}</span>
        )}

        {/* Count + bar + pct */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="revenue-progress-widget">
          <span className="font-semibold tabular-nums" style={{ color: "#3ab4d4" }} data-testid="text-conv-count">
            {count.toLocaleString()}
          </span>
          {target > 0 && (
            <>
              <span className="opacity-40">/</span>
              <span className="tabular-nums" data-testid="text-conv-target">
                {target.toLocaleString()}
              </span>
              <span className="hidden sm:inline opacity-60">signups</span>
              <MiniBar value={count} max={target} />
              <span className="tabular-nums font-medium" data-testid="text-conv-pct">
                {pct}%
              </span>
            </>
          )}
          {target === 0 && (
            <span className="opacity-60">signups</span>
          )}
        </div>
      </div>
    </>
  );
}
