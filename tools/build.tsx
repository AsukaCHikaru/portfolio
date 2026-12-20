import { readFileSync } from "node:fs";
import { resolve } from "path";
import type { ReactNode } from "react";
import ReactDOMServer from "react-dom/server";
import { ArchivePage } from "../src/pages/blog/ArchivePage";
import {
  getAbout,
  getBlogPostList,
  getList,
  getPhoto,
} from "./contentServices";
import { AboutPage } from "../src/pages/about/AboutPage";
import { ResumePage } from "../src/pages/resume/ResumePage";
import { FrontPage } from "../src/pages/frontpage/FrontPage";
import { buildRssFeed } from "./rss";
import { buildOpg } from "./build_opg";
import { formatDate } from "../src/utils/dateTimeUtil";
import type { FurtherReading, SiteData } from "../src/types";
import { ListPage } from "../src/pages/list/ListPage";
import { MusicAwardsListPage } from "../src/pages/list/MusicAwardsListPage";
import { VideoGameIndexListPage } from "../src/pages/list/VideoGameIndexListPage";
import { BucketListPage } from "../src/pages/list/BucketListPage";
import { SiteDataStoreProvider } from "../src/components/SiteDataStore";
import { PostPage } from "../src/pages/blog/PostPage";
import { ParamContext } from "../src/components/ParamContext";
import { PhotoPage } from "../src/pages/photo/PhotoPage";

// Syntax highlighting is skipped in dev unless `--highlight=true` is passed
process.env.HIGHLIGHT = String(process.argv.includes("--highlight=true"));

const CDN_URL = "https://cdn.asukawang.com";
// Read via `getEnvVar` during SSR; inlined for the client bundle below
process.env.CDN_URL = CDN_URL;

const writeFile = (
  element: ReactNode,
  path: string,
  metadata: string,
  pageData?: SiteData,
) => {
  let template = readFileSync(
    resolve(import.meta.dir, "..", "index.html"),
    "utf-8",
  );

  try {
    const html = ReactDOMServer.renderToString(<>{element}</>);

    template = template.replace(
      '<div id="root"></div>',
      `<div id="root">${html}</div>`,
    );

    template = template.replace("<head>", `<head>${metadata}`);

    if (pageData) {
      const json = JSON.stringify(pageData).replace(/<\//g, "<\\/");
      template = template.replace(
        "</head>",
        `<script type="application/json" id="__DATA__">${json}</script>\n</head>`,
      );
      Bun.write(`./dist${path}/data.json`, JSON.stringify(pageData));
    }

    if (process.env.PHASE === "dev") {
      template = template.replace(
        "</body>",
        `
<script>
// Hot reload client script
(function() {
  console.log("Hot reload client initialized");

  // First get the WebSocket port from the server
  const ws = new WebSocket('ws://localhost:3001');

  ws.onopen = () => {
    console.log("Hot reload WebSocket connected on port", 3001);
  };

  ws.onerror = (error) => {
    console.error("Hot reload WebSocket error:", error);
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "reload") {
        console.log("Hot reload triggered, refreshing page...");
        window.location.reload();
      }
    } catch (e) {
      console.error("Error parsing hot reload message:", e);
    }
  };
})();
</script>
</body>`,
      );
    }

    Bun.write(`./dist${path}/index.html`, template);
  } catch (error) {
    console.error("Error writing file:", error);
  }
};

const SITE_URL = "https://asukawang.com";

const generateMetadata = (
  title: string,
  description: string,
  opgSlug?: string,
) => {
  const ogImage = opgSlug
    ? `<meta property="og:image" content="${SITE_URL}/opg/${opgSlug}.png">`
    : "";
  return `
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta name="author" content="Asuka Wang">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    ${ogImage}
  `;
};

const buildBlog = async () => {
  const postList = await getBlogPostList();
  try {
    writeFile(
      <SiteDataStoreProvider
        context={
          new Map([
            [
              "/blog",
              {
                data: {
                  postList: postList.map(({ metadata }) => ({ metadata })),
                },
              },
            ],
          ])
        }
      >
        <ArchivePage />
      </SiteDataStoreProvider>,
      "/blog",
      generateMetadata("Blog | Asuka Wang", "Asuka Wang's blog"),
      {
        data: {
          postList: postList.map((post) => ({ metadata: post.metadata })),
        },
      },
    );
    for (const post of postList) {
      const path = `/blog/${post.metadata.pathname}`;
      await buildOpg(
        post.metadata.title,
        `blog/${post.metadata.pathname}`,
        formatDate(post.metadata.publishedAt),
      );
      writeFile(
        <SiteDataStoreProvider
          context={
            new Map([
              [
                `/blog/${post.metadata.pathname}`,
                {
                  data: post,
                },
              ],
            ])
          }
        >
          <ParamContext
            value={{
              pathParam: [
                {
                  key: "postId",
                  value: post.metadata.pathname,
                },
              ],
              searchParam: null,
            }}
          >
            <PostPage />
          </ParamContext>
        </SiteDataStoreProvider>,
        path,
        generateMetadata(
          `${post.metadata.title} | Asuka Wang`,
          post.metadata.description,
          `blog/${post.metadata.pathname}`,
        ),
        {
          data: { metadata: post.metadata, content: post.content },
        },
      );
    }
  } catch (error) {
    console.error("Error building blog:", error);
  }
};

const buildAboutPage = async () => {
  const about = await getAbout();
  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/about",
            {
              data: about,
            },
          ],
        ])
      }
    >
      <AboutPage />
    </SiteDataStoreProvider>,
    "/about",
    generateMetadata("Asuka Wang", "About Asuka Wang"),
    { data: about },
  );
};

const buildResumePage = async () => {
  writeFile(
    <ResumePage />,
    "/resume",
    generateMetadata("Resume | Asuka Wang", "Asuka Wang's resume"),
  );
};

const buildFrontPage = async () => {
  const lastCommitDate = await getLastCommitDate();
  const postList = await getBlogPostList();
  const lastPost = postList[0];
  const sameCategoryPosts = postList.filter(
    (post) =>
      post.metadata.category === lastPost.metadata.category &&
      post.metadata.pathname !== lastPost.metadata.pathname,
  );
  const furtherReading: FurtherReading =
    sameCategoryPosts.length > 0
      ? {
          type: "category",
          posts: [...sameCategoryPosts].slice(0, 5),
        }
      : {
          type: "recent",
          posts: [...postList].slice(1, 6),
        };
  const categories = [...postList]
    .reduce(
      (acc, post, _, array) => {
        if (acc.some((c) => c.name === post.metadata.category)) {
          return acc;
        }
        const category = post.metadata.category;
        const count = array.filter(
          (p) => p.metadata.category === category,
        ).length;
        return [...acc, { name: category, count }];
      },
      [] as { name: string; count: number }[],
    )
    .sort((a, b) => b.count - a.count);
  const featuredReading = postList.find((p) => p.metadata.featured);

  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/",
            {
              data: {
                leadStory: lastPost,
                lastUpdated: lastCommitDate,
                categories,
                featuredReading,
                furtherReading,
              },
            },
          ],
        ])
      }
    >
      <FrontPage />
    </SiteDataStoreProvider>,
    "/",
    generateMetadata("Asuka Wang", "Asuka Wang's personal website"),
    {
      data: {
        leadStory: lastPost,
        lastUpdated: lastCommitDate,
        furtherReading,
        categories,
        featuredReading,
      },
    },
  );
};

const buildList = async () => {
  const { musicAwards, videoGameIndex, bucketList } = await getList();

  await buildOpg(musicAwards.name, "list/music-awards");
  await buildOpg(videoGameIndex.name, "list/video-game-index");
  await buildOpg(bucketList.name, "list/bucket-list");

  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/list",
            {
              data: { musicAwards, videoGameIndex, bucketList },
            },
          ],
        ])
      }
    >
      <ListPage />
    </SiteDataStoreProvider>,
    "/list",
    generateMetadata("List | Asuka Wang", "Asuka Wang's lists"),
    { data: { musicAwards, videoGameIndex, bucketList } },
  );

  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/list/music-awards",
            {
              data: { musicAwards },
            },
          ],
        ])
      }
    >
      <MusicAwardsListPage />
    </SiteDataStoreProvider>,
    "/list/music-awards",
    generateMetadata(
      `${musicAwards.name} | Asuka Wang`,
      musicAwards.description,
      "list/music-awards",
    ),
    { data: { musicAwards } },
  );

  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/list/video-game-index",
            {
              data: { videoGameIndex },
            },
          ],
        ])
      }
    >
      <VideoGameIndexListPage />
    </SiteDataStoreProvider>,
    "/list/video-game-index",
    generateMetadata(
      `${videoGameIndex.name} | Asuka Wang`,
      videoGameIndex.description,
      "list/video-game-index",
    ),
    { data: { videoGameIndex } },
  );

  writeFile(
    <SiteDataStoreProvider
      context={
        new Map([
          [
            "/list/bucket-list",
            {
              data: { bucketList },
            },
          ],
        ])
      }
    >
      <BucketListPage />
    </SiteDataStoreProvider>,
    "/list/bucket-list",
    generateMetadata(
      `${bucketList.name} | Asuka Wang`,
      bucketList.description,
      "list/bucket-list",
    ),
    { data: { bucketList } },
  );
};

const buildPhotoPage = async () => {
  const photos = await getPhoto();

  writeFile(
    <SiteDataStoreProvider
      context={new Map([["/photo", { data: { photos } }]])}
    >
      <PhotoPage />
    </SiteDataStoreProvider>,
    "/photo",
    generateMetadata("Photo | Asuka Wang", "Asuka Wang's photos", "photo"),
    {
      data: { photos },
    },
  );
};

const writeFontCss = async () => {
  const file = await Bun.file("./src/fonts.css").text();
  const replaced = file.replace(/\.\.\/public/g, ".");
  Bun.write("./dist/fonts.css", replaced);
};

const getLastCommitDate = async () => {
  const output = await Bun.$`git log -1 --format=%cd --date=short`.text();
  return output.trim();
};

export const build = async () => {
  await Bun.$`rm -rf ./dist`;
  await buildBlog();
  await buildFrontPage();
  await buildAboutPage();
  await buildResumePage();
  await buildList();
  await buildPhotoPage();
  await writeFontCss();
  await buildRssFeed();
  await Bun.$`cp -r ./public/fonts ./dist`;
  await Bun.$`mkdir -p ./dist/public`;
  await Bun.$`cp -r ./public/images ./dist/public`;
  await Bun.$`cp -r ./public/asuka-wang_resume_ja.pdf ./dist`;

  try {
    await Bun.build({
      entrypoints: [
        "./src/index.tsx",
        "./src/style.css",
        "./node_modules/modern-normalize/modern-normalize.css",
      ],
      outdir: "./dist",
      naming: { entry: "[name].[ext]", asset: "[name].[ext]" },
      target: "browser",
      minify: process.env.PHASE === "prod",
      sourcemap: process.env.PHASE === "prod" ? "none" : "inline",
      // Inline the whole object so dynamic lookups (`process.env[key]`) also
      // resolve in the browser, where `process` doesn't exist
      define: {
        "process.env": JSON.stringify({
          PHASE: process.env.PHASE,
          HIGHLIGHT: process.env.HIGHLIGHT,
          CDN_URL,
        }),
      },
    });
  } catch (error) {
    console.error("Build failed:", error);
  }
};

await build();
