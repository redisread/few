import { runToolchain } from "./toolchain.mjs";

try {
  process.exitCode = runToolchain(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
