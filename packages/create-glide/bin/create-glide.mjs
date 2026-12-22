#!/usr/bin/env node
// npm create glide my-app: the short way to say glide create my-app.
process.argv.splice(2, 0, "create");
if (!process.argv[3]) process.argv[3] = "my-app"; // no name given
await import("@glide-dev/cli/bin/glide.mjs");
