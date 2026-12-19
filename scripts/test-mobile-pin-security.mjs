import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import ts from "typescript";

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto });
}

const source = await readFile(
  new URL("../src/lib/mobile/pin-security.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
});
const sourceUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const { createMobilePinVerifier, isValidMobilePin, verifyMobilePin } =
  await import(sourceUrl);

assert.equal(isValidMobilePin("001234"), true);
assert.equal(isValidMobilePin("12345"), false);
assert.equal(isValidMobilePin("12345a"), false);

const verifier = await createMobilePinVerifier("001234");
assert.equal(await verifyMobilePin("001234", verifier), true);
assert.equal(await verifyMobilePin("001235", verifier), false);
await assert.rejects(createMobilePinVerifier("12345"), /exactly six digits/);
await assert.rejects(verifyMobilePin("001234", "invalid"), /saved app PIN data/);

console.log("Mobile PIN security assertions: 7 passed.");
