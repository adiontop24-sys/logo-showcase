import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";

import { adsQuery } from "@/lib/vaultStore";

/**
 * Adsterra ad units for GBP Vault.
 *
 * Every unit checks `site_settings.ads_enabled` (the /admin toggle) before it
 * renders, so flipping the switch off removes ads instantly — and no ad ever
 * blocks the PDF preview or download flow.
 */

/** Adsterra key + dimensions for each banner size the site runs. */
const BANNERS = {
  "banner-300x250": { key: "b89060076941dac89a1f3d3116be3cf2", width: 300, height: 250 },
  "banner-320x50": { key: "c917fc0d697e745d921feb6b696d3fcb", width: 320, height: 50 },
} as const;

const NATIVE_KEY = "a5a3d5362628999cc6d690be62a2dc22";
const SOCIAL_BAR_SRC = "https://bauval.org/14/d19a0359f5b83434b32d64395ce31db1";
/** Sponsor smartlink — opened in a new tab, never inline in place of a download. */
export const SMARTLINK_URL = "https://araplhn.org/4/0621972b11a8cbf801dc13bf921900cb";

export type AdUnit = keyof typeof BANNERS | "native";

// The ad scripts need to run and spawn their own frames, but nothing more.
const SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

/** The `atOptions` bootstrap + loader body Adsterra expects inside a banner frame. */
function bannerDoc(key: string, width: number, height: number): string {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;overflow:hidden;background:transparent;">
<script>atOptions = { 'key': '${key}', 'format': 'iframe', 'height': ${height}, 'width': ${width}, 'params': {} };</script>
<script data-cfasync="false" src="https://bauval.org/22/${key}"></script>
</body></html>`;
}

/**
 * Best-effort sweep of the nodes Adsterra injects straight into <body> (its loader
 * scripts, ad frames and floating bars). The sponsor <a> React renders is never
 * touched — it is not in the selector, and only `src` is probed, never `href`.
 */
function clearInjectedAds() {
  if (typeof document === "undefined") return;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("script, iframe, ins, div, span"))) {
    const label = `${el.id} ${typeof el.className === "string" ? el.className : ""}`;
    const src = el.getAttribute("src") ?? "";
    if (/adsterra/i.test(label) || /bauval\.org|araplhn\.org/i.test(src)) el.remove();
  }
}

/** Strictly true only when Supabase says so — stays false while loading, or on error/null. */
function useAdsEnabled(active = true): boolean {
  const { data } = useQuery({ ...adsQuery(), enabled: active });
  return data === true;
}

/** Appends a third-party <script> to <body> once; on unmount removes it with its leftovers. */
function useBodyScript(id: string, src: string, attrs: Record<string, string> = {}) {
  useEffect(() => {
    if (document.getElementById(id)) return;
    const script = document.createElement("script");
    script.id = id;
    script.src = src;
    script.async = true;
    for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
    document.body.appendChild(script);
    return () => {
      document.getElementById(id)?.remove();
      // Flipping the /admin switch off clears the tags Adsterra left behind, live — no reload.
      clearInjectedAds();
    };
  }, [id, src]);
}

/** Native banner: one script into <body>, filling the container it looks for by id. */
function NativeAd() {
  useBodyScript(`adsterra-native-${NATIVE_KEY}`, `https://bauval.org/21/${NATIVE_KEY}`, {
    "data-cfasync": "false",
    fetchpriority: "high",
  });
  return <div id={`container-${NATIVE_KEY}`} />;
}

/** Renders a single banner or native unit; stays null while ads are disabled. */
export function AdsterraAd({ unit, className }: { unit: AdUnit; className?: string }) {
  const enabled = useAdsEnabled();
  if (!enabled) return null;
  if (unit === "native") {
    return (
      <div className={className}>
        <NativeAd />
      </div>
    );
  }
  const { key, width, height } = BANNERS[unit];
  return (
    <div className={className} style={{ width, maxWidth: "100%" }}>
      <iframe
        title="Advertisement"
        srcDoc={bannerDoc(key, width, height)}
        sandbox={SANDBOX}
        width={width}
        height={height}
        style={{ display: "block", width, height, border: 0 }}
      />
    </div>
  );
}

function SocialBarScript() {
  useBodyScript("adsterra-social-bar", SOCIAL_BAR_SRC, { "data-cfasync": "false" });
  return null;
}

/** Global social bar: only when ads are on, and never on the moderator panel. */
export function AdsterraSocialBar() {
  const isAdmin = useRouterState({ select: (state) => state.location.pathname.startsWith("/admin") });
  const enabled = useAdsEnabled(!isAdmin);
  if (isAdmin || !enabled) return null;
  return <SocialBarScript />;
}

/** Subtle sponsor link shown under the download button; never replaces it. */
export function AdsterraSmartlink({ className }: { className?: string }) {
  const enabled = useAdsEnabled();
  if (!enabled) return null;
  return (
    <a
      href={SMARTLINK_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={
        className ??
        "text-center text-xs text-muted-foreground underline-offset-4 hover:text-teal hover:underline"
      }
    >
      Support GBP Vault (Sponsor Link)
    </a>
  );
}
