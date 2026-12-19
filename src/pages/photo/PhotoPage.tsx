import { Helmet } from "../../components/Helmet";
import { Layout } from "../../components/Layout";
import { useSiteData } from "../../components/SiteDataStore";
import { getEnvVar } from "../../utils/envUtil";

export const PhotoPage = () => {
  const siteData = useSiteData({ path: "/photo" });

  if (!siteData) {
    return null;
  }

  const { photos } = siteData.data;
  const lastPhoto = photos[0];

  return (
    <>
      <Helmet title="Photo | Asuka Wang" description="Asuka Wang's photos" />
      <Layout>
        <h1 className="list-page-header">Photo</h1>

        <img
          src={`${getEnvVar("CDN_URL")}/images/photo/portfolio_photo_1.jpeg`}
        />
      </Layout>
    </>
  );
};
