import { useState } from "react";
import { formatDate } from "../utils/dateTimeUtil";
import { Link } from "./Link";

export const SiteHeader = () => (
  <header className="site-header">
    <div className="header-content">
      <div className="header_left_content">
        <nav>
          <Link to="/blog">blog</Link>
          <Link to="/list">list</Link>
          <Link to="/photo">photo</Link>
          <Link to="/about">about</Link>
          <a href="/blog/feed.xml" target="_blank">
            rss
          </a>
        </nav>
        <MobileNavMenuButton />
      </div>
      <h1>
        <Link to="/">ASUKA WANG</Link>
      </h1>
      <div className="header_right_content" />
    </div>
    <div className="header-divider" />
  </header>
);

export const FrontPageHeader = ({ lastUpdated }: { lastUpdated: string }) => (
  <header className="frontpage-header">
    <div>
      <div className="frontpage-header_left_content">
        <p className="frontpage-header-slogan">
          &quot;The Work{"\n"}Goes On&quot;
        </p>
        <MobileNavMenuButton />
      </div>
      <h1>
        <Link to="/">ASUKA WANG</Link>
      </h1>
      <div className="frontpage-header_right_content">
        Last Updated{"\n"}
        <time dateTime={lastUpdated}>{formatDate(lastUpdated)}</time>
      </div>
    </div>
    <nav>
      <Link to="/blog">blog</Link>
      <Link to="/list">list</Link>
      <Link to="/photo">photo</Link>
      <Link to="/about">about</Link>
      <a href="/blog/feed.xml" target="_blank">
        rss
      </a>
    </nav>
    <div className="frontpage-header-divider" />
  </header>
);

const MobileNavMenuButton = () => {
  const [isMenuShown, setIsMenuShown] = useState(false);
  return (
    <>
      <button
        type="button"
        className="frontpage-header-menu-button"
        onClick={() => setIsMenuShown((prev) => !prev)}
      >
        {isMenuShown ? "close" : "menu"}
      </button>
      {isMenuShown ? (
        <>
          <div className="mobile-nav-menu">
            <nav>
              <Link to="/blog">blog</Link>
              <Link to="/list">list</Link>
              <Link to="/photo">photo</Link>
              <Link to="/about">about</Link>
              <a href="/blog/feed.xml" target="_blank">
                rss
              </a>
            </nav>
          </div>
          <div
            className="mobile-nav-menu-backdrop"
            onClick={() => setIsMenuShown(false)}
          />
        </>
      ) : null}
    </>
  );
};
