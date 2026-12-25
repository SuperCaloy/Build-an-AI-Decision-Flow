import { Inngest } from "inngest";

/**
 * In dev (next dev, INNGEST_DEV=1) the SDK targets the local Inngest dev server
 * at http://localhost:8288. Production uses Inngest Cloud with its own keys.
 */
export const inngest = new Inngest({
  id: "decision-flow",
  isDev:
    process.env.INNGEST_DEV === "1" || process.env.NODE_ENV === "development",
});
