import type { Photo, PostMetaData } from "../src/types";
import { amp } from "./markdownParser";
import { existsSync } from "fs";

export const convertFrontmatterToPostMetaData = (
  frontmatter: Record<string, string>,
): PostMetaData => {
  return {
    title: frontmatter.title,
    description: frontmatter.description,
    publishedAt: frontmatter.published,
    updatedAt: frontmatter.updated ?? undefined,
    pathname: frontmatter.pathname,
    category: frontmatter.category,
    topic: frontmatter.topic,
    language: frontmatter.language,
    featured: frontmatter.featured === "true",
    thumbnail: frontmatter.thumbnail,
    thumbnailDirection: frontmatter[
      "thumbnail-direction"
    ] as PostMetaData["thumbnailDirection"],
  };
};

export const parsePost = async (filePath: string) => {
  const fileContent = await Bun.file(filePath).text();
  const { frontmatter, blocks } = amp.parse(fileContent);
  return {
    metadata: convertFrontmatterToPostMetaData(frontmatter),
    content: blocks,
  };
};

const parsePhotoLine = (line: string): Photo => {
  const properties = Object.fromEntries(
    line
      .replace(/^-\s*/, "")
      .split("::")
      .filter((segment) => segment.includes("="))
      .map((segment) => {
        const separatorIndex = segment.indexOf("=");
        const key = segment.slice(0, separatorIndex).trim();
        const value = segment
          .slice(separatorIndex + 1)
          .trim()
          .replace(/^"(.*)"$/, "$1");
        return [key, value];
      }),
  ) as Record<string, string | undefined>;

  const { name, location, time, camera } = properties;
  if (!name || !location || !time || !camera) {
    throw new Error(`Photo entry is missing a required property: ${line}`);
  }

  return {
    filename: name,
    location,
    time,
    camera,
    lens: properties.lens,
    iso: properties.iso,
    aperture: properties.aperture,
    focalLength: properties.focal_length,
    shutterSpeed: properties.shutter_speed,
  };
};

export const parsePhotoList = async (filePath: string): Promise<Photo[]> => {
  const fileContent = await Bun.file(filePath).text();

  return fileContent
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- ::name="))
    .map(parsePhotoLine);
};

export const checkSymlinkExist = (path: string) => {
  if (existsSync(path)) {
    return;
  }
  console.log(`Symbolic link at ${path} does not exist.`);
  process.exit(0);
};
