import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateAndroidBranding } from "./generate-android-branding.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const androidDirectory = path.join(projectRoot, "android");
const serverUrl =
  process.env.CAPACITOR_SERVER_URL?.trim() ||
  "https://original-quozira-workspace.vercel.app";

let parsedServerUrl;
try {
  parsedServerUrl = new URL(serverUrl);
} catch {
  throw new Error("CAPACITOR_SERVER_URL must be an absolute HTTPS URL.");
}

if (
  parsedServerUrl.protocol !== "https:" ||
  parsedServerUrl.username ||
  parsedServerUrl.password
) {
  throw new Error("CAPACITOR_SERVER_URL must be an absolute HTTPS URL.");
}

const env = {
  ...process.env,
  CAPACITOR_SERVER_URL: parsedServerUrl.origin,
  CAPACITOR_DEBUG: "false",
};

if (!env.JAVA_HOME && process.platform === "win32") {
  const androidStudioJavaHomes = [
    path.join(process.env.ProgramFiles || "C:\\Program Files", "Android", "Android Studio", "jbr"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Android Studio", "jbr"),
  ];
  const androidStudioJavaHome = androidStudioJavaHomes.find((javaHome) =>
    existsSync(path.join(javaHome, "bin", "java.exe")),
  );
  if (androidStudioJavaHome) {
    env.JAVA_HOME = androidStudioJavaHome;
    env.PATH = `${path.join(androidStudioJavaHome, "bin")}${path.delimiter}${env.PATH || ""}`;
  }
}

function run(command, args, cwd) {
  const windowsCommand = `${command} ${args.join(" ")}`;
  const result = spawnSync(
    process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : command,
    process.platform === "win32" ? ["/d", "/c", windowsCommand] : args,
    {
      cwd,
      env,
      stdio: "inherit",
    },
  );

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} exited with status ${result.status ?? "unknown"}.`);
  }
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const gradle = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
const sourceApk = path.join(
  androidDirectory,
  "app",
  "build",
  "outputs",
  "apk",
  "debug",
  "app-debug.apk",
);
const downloadDirectory = path.join(projectRoot, "public", "downloads");
const downloadApk = path.join(downloadDirectory, "quozira-workspace.apk");

mkdirSync(downloadDirectory, { recursive: true });
let temporaryDirectory;
let previousApk;
if (existsSync(downloadApk)) {
  temporaryDirectory = mkdtempSync(path.join(tmpdir(), "quozira-apk-build-"));
  previousApk = path.join(temporaryDirectory, path.basename(downloadApk));
  renameSync(downloadApk, previousApk);
}

try {
  await generateAndroidBranding(projectRoot);
  run(npx, ["cap", "sync", "android"], projectRoot);
  run(gradle, ["assembleDebug"], androidDirectory);
  copyFileSync(sourceApk, downloadApk);
} catch (error) {
  if (previousApk && existsSync(previousApk)) {
    if (existsSync(downloadApk)) {
      rmSync(downloadApk);
    }
    renameSync(previousApk, downloadApk);
  }
  throw error;
} finally {
  if (temporaryDirectory) {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

console.log(
  `APK ready at /downloads/quozira-workspace.apk (${(
    statSync(downloadApk).size /
    1024 /
    1024
  ).toFixed(1)} MB)`,
);
