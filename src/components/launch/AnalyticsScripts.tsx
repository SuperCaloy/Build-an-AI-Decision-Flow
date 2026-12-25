import Script from "next/script";
import {
  getAnalyticsScriptConfigs,
  resolveLaunchConfig,
} from "@/lib/launch/config";

export function AnalyticsScripts() {
  const scripts = getAnalyticsScriptConfigs(resolveLaunchConfig());
  if (scripts.length === 0) return null;

  return (
    <>
      {scripts.map((script) => (
        <Script
          key={script.id}
          id={script.id}
          src={script.src}
          strategy="afterInteractive"
          {...script.dataAttributes}
        />
      ))}
    </>
  );
}
