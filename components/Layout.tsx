import type { RenderableProps } from "preact";
import { DiscordFooterLine } from "./DiscordUpdates";
import { DiscordIcon, Logo } from "./icons";
import { DISCORD_URL } from "./links";
import nav from "./Navbar.module.css";
import classes from "./Layout.module.css";
import type { Theme } from "./theme";
import { Anchor, SegmentedControl, Text } from "./ui";

/** The timelines' front door, which every timeline page belongs to. Only
 * from xs up: on a phone the section links fill the bar, the logo leads
 * there, and the section pages link to the timelines in their text. */
const TIMELINES = { href: "/", label: "Timelines" };

const NAV_LINKS = [
  { href: "/uscis", label: "USCIS" },
  { href: "/nvc", label: "NVC" },
  { href: "/consulates", label: "Consulates" },
  { href: "/visa-bulletin", label: "Visa Bulletin" },
];

/** Nothing in the header may wrap: it has a fixed height, so a second row of
 * links would be painted over the page's content on narrow screens. Where the
 * links do not fit, their strip scrolls sideways, and client/page.ts fades
 * the edge that has links past it. */
function Header({ path }: { path: string }) {
  const current = (isCurrent: boolean) => (isCurrent ? "page" : undefined);
  return (
    <header className={classes.header}>
      <div className={classes.bar}>
        <a href="/" className={nav.brand} aria-label="VisaWhen home">
          <Logo />
          <Text span inherit className={nav.wordmark} visibleFrom="xs">
            VisaWhen
          </Text>
        </a>
        <nav className={nav.links} aria-label="Sections">
          <a
            href={TIMELINES.href}
            className={`${nav.link} ${nav.timelines}`}
            aria-current={current(
              path === "/" || path.startsWith("/timeline/"),
            )}
          >
            {TIMELINES.label}
          </a>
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
        {/* Below sm the links take the whole bar; the footer has the Discord
            link on every screen. */}
        <a
          className={`${nav.discord} ${classes.discord}`}
          target="_blank"
          rel="noopener"
          href={DISCORD_URL}
          aria-label="Join the Discord community"
        >
          <DiscordIcon />
          <Text span inherit visibleFrom="md">
            Join the Discord community
          </Text>
          <Text span inherit hiddenFrom="md">
            Discord
          </Text>
        </a>
      </div>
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
    <footer>
      <div className={classes.footer}>
        <div>
          <Text size="sm" maw="62ch">
            VisaWhen is an independent project, not affiliated with USCIS, the
            State Department or any other government agency, and nothing on it
            is legal advice.{" "}
            <Anchor href="/about">Where the data comes from</Anchor>.
          </Text>
          <DiscordFooterLine />
        </div>
        <div>
          <Text size="sm">
            Hey, I&rsquo;m <Anchor href="https://underyx.me">Bence Nagy</Anchor>{" "}
            and I made this website (
            <Anchor href="https://github.com/underyx/visawhen">
              source code on GitHub
            </Anchor>
            ) while waiting for my CR-1 visa in 2021. If you found it useful,
            consider{" "}
            <Anchor href="https://ko-fi.com/underyx">
              getting me a coffee
            </Anchor>
            . Who knows, maybe your donation will end up on my I&#8209;864.
          </Text>
          <Text className={classes.signoff} mt="sm">
            Good luck to you all!
          </Text>
        </div>
        <ThemeSwitch />
      </div>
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
      <main className={classes.main}>
        <div>{children}</div>
        <Footer />
      </main>
    </>
  );
}
