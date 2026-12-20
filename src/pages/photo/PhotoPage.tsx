import { Fragment } from "react/jsx-runtime";
import { Helmet } from "../../components/Helmet";
import { Layout } from "../../components/Layout";
import { useSiteData } from "../../components/SiteDataStore";
import type { Photo } from "../../types";
import { getEnvVar } from "../../utils/envUtil";

const getShotDetail = (photo: Photo) => {
  const result = [photo.camera];
  if (photo.lens) result.push(photo.lens);
  if (photo.iso) result.push(`ISO ${photo.iso}`);
  if (photo.focalLength) result.push(`${photo.focalLength}mm`);
  if (photo.aperture) result.push(`f${photo.aperture}`);
  if (photo.shutterSpeed) result.push(`${photo.shutterSpeed}s`);

  return result;
};

export const PhotoPage = () => {
  const siteData = useSiteData({ path: "/photo" });

  if (!siteData) {
    return null;
  }

  const { photos } = siteData.data;
  const lastPhoto = photos[photos.length - 1];
  return (
    <>
      <Helmet title="Photo | Asuka Wang" description="Asuka Wang's photos" />
      <Layout>
        <h1 className="photo-page-header">Photo</h1>
        <div className="photo-page-content">
          <img
            src={`${getEnvVar("CDN_URL")}/images/photo/${lastPhoto.filename}.webp`}
          />
          <div className="photo-page-side-panel">
            <div className="photo-page-photo-info">
              <p>
                {lastPhoto.location}, {lastPhoto.time}
              </p>
              <p>
                {getShotDetail(lastPhoto).map((item, i) => (
                  <Fragment key={item}>
                    {i !== 0 ? (
                      <span className="photo-page-photo-info-divider">|</span>
                    ) : null}
                    <span>{item}</span>
                  </Fragment>
                ))}
              </p>
            </div>
            <div className="photo-page-note">
              <p>
                Photo page is inspired by{" "}
                <a
                  href="https://robertbirming.com/make-photo-pages/"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Robert Birming
                </a>
                .
              </p>
            </div>
          </div>
        </div>
      </Layout>
    </>
  );
};
