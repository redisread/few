import { runToolchain } from "./toolchain.mjs";

try {
  process.exitCode = runToolchain(["check"]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
