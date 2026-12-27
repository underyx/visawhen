import type { RenderableProps } from "preact";
import { DiscordFooterLine } from "./DiscordUpdates";
import { DiscordIcon, Logo, PlaneIcon, Wordmark } from "./icons";
import { DISCORD_URL } from "./links";
import nav from "./Navbar.module.css";
import classes from "./Layout.module.css";
import type { Theme } from "./theme";
import { Anchor, SegmentedControl, Stack, Text } from "./ui";

const NAV_LINKS = [
  { href: "/uscis", label: "USCIS" },
  { href: "/nvc", label: "NVC" },
  { href: "/consulates", label: "Consulates" },
  { href: "/visa-bulletin", label: "Visa Bulletin" },
];

/** The site's name with the way to the timelines, and the sections: under it
 * on a phone, beside it from sm up. Where the sections do not fit (a phone
 * with large text), their strip scrolls sideways, and client/page.ts fades
 * the edge that has links past it. */
function Header({ path }: { path: string }) {
  const current = (isCurrent: boolean) => (isCurrent ? "page" : undefined);
  return (
    <header className={classes.header}>
      <div className={classes.bar}>
        <a href="/" className={nav.brand} aria-label="VisaWhen home">
          <Logo />
          <Wordmark />
        </a>
        <a
          href="/"
          className={`${nav.link} ${classes.timelines}`}
          aria-current={current(path === "/" || path.startsWith("/timeline/"))}
        >
          Your timeline
        </a>
        <nav
          className={`${nav.links} ${classes.sections}`}
          aria-label="Sections"
        >
          {NAV_LINKS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className={nav.link}
              aria-current={current(
                path === href || path.startsWith(`${href}/`),
              )}
            >
              {label}
            </a>
          ))}
        </nav>
        {/* on a phone, the footer has it */}
        <a
          className={`${nav.discord} ${classes.discord}`}
          target="_blank"
          rel="noopener"
          href={DISCORD_URL}
        >
          <DiscordIcon />
          Discord
        </a>
      </div>
      <div className="vw-waves" />
    </header>
  );
}

const THEMES: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Light or dark colours; client/theme.ts runs it */
function ThemeSwitch() {
  return (
    <div className={classes.theme}>
      Colors
      <SegmentedControl
        size="xs"
        aria-label="Colors"
        data-theme-switch=""
        data={THEMES}
        value="system"
      />
    </div>
  );
}

function Footer() {
  return (
    <footer className={classes.footer}>
      <div className={classes.crossing} aria-hidden="true">
        <PlaneIcon className={classes.plane} data-moves="once" />
        <div className="vw-waves" />
      </div>
      <Stack gap="sm">
        <Text size="sm">
          VisaWhen is not a government website, and this is not legal advice.{" "}
          <Anchor href="/about">Where the data comes from</Anchor>.
        </Text>
        <Text size="sm">
          Made by <Anchor href="https://underyx.me">Bence Nagy</Anchor> while
          waiting for a CR&#8209;1 visa. The{" "}
          <Anchor href="https://github.com/underyx/visawhen">code</Anchor> is
          public. If it helped you, you can{" "}
          <Anchor href="https://ko-fi.com/underyx">buy me a coffee</Anchor>.
          Good luck to you all!
        </Text>
        <DiscordFooterLine />
        <ThemeSwitch />
      </Stack>
    </footer>
  );
}

/** What is around every page: the header, and the footer under the page */
export default function Layout({
  path,
  children,
}: RenderableProps<{ path: string }>) {
  return (
    <>
      <Header path={path} />
      <main className={classes.main}>{children}</main>
      <Footer />
    </>
  );
}
