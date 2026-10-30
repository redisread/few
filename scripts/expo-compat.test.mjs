import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

// Remove this compatibility check with the Expo CLI Zod security override.
const expoRequire = createRequire(realpathSync("apps/mobile/node_modules/expo/package.json"));
const cliRequire = createRequire(expoRequire.resolve("@expo/cli/package.json"));
const { PluginSchema, DevToolsPluginOutputSchema } = cliRequire(
  "./build/src/start/server/DevToolsPlugin.schema.js",
);

test("Expo devtools validates valid and invalid plugin data with the patched Zod", () => {
  const plugin = {
    packageName: "local-plugin",
    packageRoot: "/tmp/plugin",
    cliExtensions: {
      description: "Local test",
      entryPoint: "index.js",
      commands: [
        {
          name: "inspect",
          title: "Inspect",
          environments: ["cli", "mcp"],
          parameters: [{ name: "count", type: "number" }],
        },
      ],
    },
  };
  assert.equal(PluginSchema.safeParse(plugin).success, true);
  assert.equal(PluginSchema.safeParse({ ...plugin, packageName: "" }).success, false);
  assert.equal(
    DevToolsPluginOutputSchema.safeParse([{ type: "text", text: "ready", level: "info" }]).success,
    true,
  );
  assert.equal(
    DevToolsPluginOutputSchema.safeParse([{ type: "image", url: "not a url" }]).success,
    false,
  );
});
