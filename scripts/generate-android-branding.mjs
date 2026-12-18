import sharp from "sharp";
import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const brandNavy = "#08236a";

async function createLogo(source, size) {
  return sharp(source)
    .resize(size, size, { fit: "contain" })
    .png()
    .toBuffer();
}

async function saveLauncherIcon(directory, name, size, logo, shape) {
  const backgroundSvg =
    shape === "circle"
      ? `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${brandNavy}"/></svg>`
      : `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${brandNavy}"/></svg>`;
  const logoSize = Math.round(size * 0.72);
  const logoImage = await createLogo(logo, logoSize);
  const icon = await sharp(Buffer.from(backgroundSvg))
    .composite([
      {
        input: logoImage,
        left: Math.round((size - logoSize) / 2),
        top: Math.round((size - logoSize) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();

  await writeFile(path.join(directory, name), icon);
}

async function saveAdaptiveForeground(directory, size, logo) {
  const logoSize = Math.round(size * 0.68);
  const logoImage = await createLogo(logo, logoSize);
  const foreground = await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: logoImage,
        left: Math.round((size - logoSize) / 2),
        top: Math.round((size - logoSize) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();

  await writeFile(path.join(directory, "ic_launcher_foreground.png"), foreground);
}

async function saveSplashImage(filePath, logo, wordmark) {
  const { width, height } = await sharp(filePath).metadata();
  const markSize = Math.round(Math.min(width * 0.2, height * 0.2, 260));
  const wordmarkWidth = Math.round(Math.min(width * 0.54, 780));
  const mark = await createLogo(logo, markSize);
  const wordmarkImage = await sharp(wordmark)
    .resize({ width: wordmarkWidth, withoutEnlargement: true })
    .png()
    .toBuffer();
  const wordmarkMetadata = await sharp(wordmarkImage).metadata();
  const gap = Math.round(height * 0.025);
  const contentHeight = markSize + gap + (wordmarkMetadata.height ?? 0);
  const contentTop = Math.round((height - contentHeight) / 2);
  const canvas = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#ffffff",
    },
  })
    .composite([
      {
        input: mark,
        left: Math.round((width - markSize) / 2),
        top: contentTop,
      },
      {
        input: wordmarkImage,
        left: Math.round((width - (wordmarkMetadata.width ?? 0)) / 2),
        top: contentTop + markSize + gap,
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();

  await writeFile(filePath, canvas);
}

export async function generateAndroidBranding(projectRoot) {
  const resources = path.join(projectRoot, "android", "app", "src", "main", "res");
  const logo = path.join(projectRoot, "public", "quozira-emblem.png");
  const wordmark = path.join(projectRoot, "public", "quozira-logo-full.png");
  const densities = [
    { name: "mdpi", scale: 1 },
    { name: "hdpi", scale: 1.5 },
    { name: "xhdpi", scale: 2 },
    { name: "xxhdpi", scale: 3 },
    { name: "xxxhdpi", scale: 4 },
  ];

  for (const { name, scale } of densities) {
    const directory = path.join(resources, `mipmap-${name}`);
    const iconSize = Math.round(48 * scale);
    await saveLauncherIcon(directory, "ic_launcher.png", iconSize, logo, "square");
    await saveLauncherIcon(
      directory,
      "ic_launcher_round.png",
      iconSize,
      logo,
      "circle",
    );
    await saveAdaptiveForeground(
      directory,
      Math.round(108 * scale),
      logo,
    );
  }

  const resourceDirectories = await readdir(resources, {
    withFileTypes: true,
  });
  const splashPaths = [];
  for (const directory of resourceDirectories) {
    if (
      directory.isDirectory() &&
      (directory.name === "drawable" ||
        directory.name.startsWith("drawable-port-") ||
        directory.name.startsWith("drawable-land-"))
    ) {
      splashPaths.push(path.join(resources, directory.name, "splash.png"));
    }
  }
  for (const splashPath of splashPaths) {
    await saveSplashImage(splashPath, logo, wordmark);
  }
}
