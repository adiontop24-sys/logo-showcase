import { useQuery } from "@tanstack/react-query";

import { adsQuery } from "@/lib/vaultStore";

/** Sponsor placeholders: a 320x50 strip on phones and a 300x250 box on larger screens. */
export function PromoSlot() {
  const { data: enabled } = useQuery(adsQuery());
  if (!enabled) return null;
  const box =
    "items-center justify-center rounded-lg border border-dashed border-border bg-card/60 text-xs text-muted-foreground";
  return (
    <aside aria-label="Sponsored" className="flex justify-center py-2">
      <div className={`flex h-[50px] w-[320px] max-w-full md:hidden ${box}`}>Sponsor space · 320 × 50</div>
      <div className={`hidden h-[250px] w-[300px] md:flex ${box}`}>Sponsor space · 300 × 250</div>
    </aside>
  );
}
