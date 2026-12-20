// Syncs photos from the local photo folder to the R2 bucket behind CDN_URL.
//
//   1. Validates that the photo folder and the photo info note list the same
//      images (throws on mismatch).
//   2. Lists what is already in the bucket under `images/photo/`.
//   3. Converts only the missing photos to WebP (in memory, original size) and
//      uploads them.
//
// Reads directly from the symlinked folder and never writes to disk, so no
// temp folder or cleanup is needed.
//
// Usage: bun run tools/uploadPhoto.ts [--dry-run]
// Credentials: env/.env.r2 (gitignored) with R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
// R2_SECRET_ACCESS_KEY, R2_BUCKET.
import { readdirSync } from "fs";
import { extname, resolve } from "path";
import { S3Client } from "bun";
import sharp from "sharp";
import { parsePhotoList } from "./contentUtils";
import { parseEnv } from "./env";

const PHOTO_FOLDER_PATH = "./symbolicLinks/photoFolder";
const PHOTO_INFO_PATH = "./symbolicLinks/photoInfo";
const CREDENTIALS_PATH = "./env/.env.prod";
const BUCKET_PREFIX = "images/photo/";
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".tif", ".tiff"];
const REQUIRED_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
] as const;

// Quality 90 + max effort keeps photos visually lossless while still cutting
// size considerably. Dimensions are left untouched.
const WEBP_OPTIONS = { quality: 90, effort: 6, smartSubsample: true };

type Credentials = Record<(typeof REQUIRED_KEYS)[number], string>;

// ---------- pure helpers ----------

const isImageFile = (filename: string) => {
  return IMAGE_EXTENSIONS.includes(extname(filename).toLowerCase());
};

const stripExtension = (filename: string) => {
  return filename.slice(0, -extname(filename).length);
};

const toWebpName = (filename: string) => {
  return `${stripExtension(filename)}.webp`;
};

const toObjectKey = (filename: string) => {
  return `${BUCKET_PREFIX}${toWebpName(filename)}`;
};

const difference = (from: string[], exclude: string[]) => {
  return from.filter((item) => !exclude.includes(item));
};

const findDuplicates = (items: string[]) => {
  return items.filter((item, index) => items.indexOf(item) !== index);
};

// Photo info names have no extension, so folder files are compared by base
// name regardless of extension.
const describeMismatch = (folderNames: string[], infoNames: string[]) => {
  const folderBaseNames = folderNames.map(stripExtension);
  const notInInfo = difference(folderBaseNames, infoNames);
  const notInFolder = difference(infoNames, folderBaseNames);
  const duplicatedWebpNames = findDuplicates(folderNames.map(toWebpName));
  return [
    notInInfo.length > 0 ? `In folder but not in info: ${notInInfo}` : "",
    notInFolder.length > 0 ? `In info but not in folder: ${notInFolder}` : "",
    duplicatedWebpNames.length > 0
      ? `Files collide after WebP conversion: ${duplicatedWebpNames}`
      : "",
  ].filter((line) => line !== "");
};

const planSync = (localNames: string[], remoteKeys: string[]) => {
  const expectedKeys = localNames.map(toObjectKey);
  return {
    toUpload: localNames.filter(
      (name) => !remoteKeys.includes(toObjectKey(name)),
    ),
    orphaned: difference(remoteKeys, expectedKeys),
  };
};

// ---------- effects ----------

const readCredentials = async (): Promise<Credentials> => {
  const file = Bun.file(CREDENTIALS_PATH);
  if (!(await file.exists())) {
    throw new Error(`Credentials file not found: ${CREDENTIALS_PATH}`);
  }
  const entries = parseEnv(await file.text());
  const missingKeys = REQUIRED_KEYS.filter((key) => !entries[key]);
  if (missingKeys.length > 0) {
    throw new Error(`Missing in ${CREDENTIALS_PATH}: ${missingKeys}`);
  }
  return Object.fromEntries(
    REQUIRED_KEYS.map((key) => [key, entries[key]]),
  ) as Credentials;
};

const createClient = (credentials: Credentials) => {
  return new S3Client({
    accessKeyId: credentials.R2_ACCESS_KEY_ID,
    secretAccessKey: credentials.R2_SECRET_ACCESS_KEY,
    bucket: credentials.R2_BUCKET,
    endpoint: `https://${credentials.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  });
};

const readFolderImageNames = () => {
  return readdirSync(PHOTO_FOLDER_PATH).filter(isImageFile).sort();
};

const readInfoImageNames = async () => {
  const photos = await parsePhotoList(PHOTO_INFO_PATH);
  return photos.map((photo) => photo.filename).sort();
};

const validateLocalPhotos = async () => {
  const folderNames = readFolderImageNames();
  const infoNames = await readInfoImageNames();
  const problems = describeMismatch(folderNames, infoNames);
  if (problems.length > 0) {
    throw new Error(
      `Photo folder and photo info do not match:\n  ${problems.join("\n  ")}`,
    );
  }
  return folderNames;
};

const listRemoteKeys = async (
  client: S3Client,
  continuationToken?: string,
): Promise<string[]> => {
  const response = await client.list({
    prefix: BUCKET_PREFIX,
    continuationToken,
  });
  const keys = (response.contents ?? []).map((object) => object.key);
  if (!response.isTruncated) {
    return keys;
  }
  return [
    ...keys,
    ...(await listRemoteKeys(client, response.nextContinuationToken)),
  ];
};

const convertToWebp = (filename: string) => {
  // `rotate()` bakes in the EXIF orientation, since metadata (EXIF/GPS) is
  // stripped from the output.
  return sharp(resolve(PHOTO_FOLDER_PATH, filename))
    .rotate()
    .webp(WEBP_OPTIONS)
    .toBuffer();
};

const formatSize = (bytes: number) => {
  return `${(bytes / 1024 / 1024).toFixed(2)}MB`;
};

const uploadPhoto = async (client: S3Client, filename: string) => {
  const key = toObjectKey(filename);
  const webp = await convertToWebp(filename);
  await client.write(key, webp, { type: "image/webp" });
  const originalSize = Bun.file(resolve(PHOTO_FOLDER_PATH, filename)).size;
  console.log(
    `Uploaded ${key} (${formatSize(originalSize)} -> ${formatSize(webp.length)})`,
  );
  return key;
};

const main = async (isDryRun: boolean) => {
  const localNames = await validateLocalPhotos();
  console.log(`Local photos OK: ${localNames.length} file(s).`);

  const client = createClient(await readCredentials());
  const remoteKeys = await listRemoteKeys(client);
  const { toUpload, orphaned } = planSync(localNames, remoteKeys);

  if (orphaned.length > 0) {
    console.warn(
      `In bucket but not local (not deleted): ${orphaned.join(", ")}`,
    );
  }
  if (toUpload.length === 0) {
    console.log("Bucket is up to date.");
    return;
  }
  if (isDryRun) {
    console.log(`Would upload: ${toUpload.join(", ")}`);
    return;
  }

  await Promise.all(toUpload.map((filename) => uploadPhoto(client, filename)));
  console.log(`Uploaded ${toUpload.length} photo(s).`);
};

if (import.meta.main) {
  await main(process.argv.includes("--dry-run"));
}
