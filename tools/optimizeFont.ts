import { resolve } from "path";
import { getBlogPostList } from "./contentServices";

const DIST = resolve(import.meta.dir, "..", "dist");

const runSubfont = async () => {
  const postList = await getBlogPostList();
  const cjkPages = postList
    .filter((post) => post.metadata.language !== "en-US")
    .map((post) => resolve(DIST, "blog", post.metadata.pathname, "index.html"));
  await Bun.$`subfontrs ${DIST} ${cjkPages}`;
};

await runSubfont();
