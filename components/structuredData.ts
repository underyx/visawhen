import type { BreadcrumbList, Person, WebSite, WithContext } from "schema-dts";

// schema.org data for search engines, for <Head>'s jsonLd (site/context.ts)

const SITE_URL = "https://visawhen.com";

/** Who makes the site, as its datasets name him */
export const CREATOR: Person = {
  "@type": "Person",
  familyName: "Nagy",
  givenName: "Bence",
  additionalName: "underyx",
  url: "https://underyx.me",
};

/** The license of the site's code and data */
export const LICENSE_URL =
  "https://github.com/underyx/visawhen/blob/main/LICENSE";

/** The site itself, for the home page: search engines show its name next to
 * its pages in results. */
export function webSite(): WithContext<WebSite> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "VisaWhen",
    url: SITE_URL,
    inLanguage: "en",
  };
}

/** Where a page sits in the site, from its section down to the page itself:
 * search results can show this path instead of the page's address. */
export function breadcrumbs(
  crumbs: { name: string; path: string }[],
): WithContext<BreadcrumbList> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: `${SITE_URL}${path}`,
    })),
  };
}
