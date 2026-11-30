// The archive has one prerendered client page. Package its HTML, public assets,
// and versioned Next.js chunks. Server build output stays on the build machine.
import { cp, mkdir, rm } from "node:fs/promises";
const out = ".cloudflare-assets";
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp("public", out, { recursive: true });
await cp(".next/server/app/index.html", out + "/index.html");
await cp(".next/static", out + "/_next/static", { recursive: true });
