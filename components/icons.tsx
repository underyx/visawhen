import type { SVGAttributes } from "preact";

// The handful of icons the site uses, as inline SVG. They inherit the text
// colour and size (1em) of wherever they are placed, so they need no CSS of
// their own — which is what the previous icon library depended on.
type IconProps = SVGAttributes<SVGSVGElement>;

function StrokeIcon({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={2.5}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="m15 6-6 6 6 6" />
    </StrokeIcon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="m9 6 6 6-6 6" />
    </StrokeIcon>
  );
}

/** For a notice that holds only for now */
export function HourglassIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 3h12M6 21h12" />
      <path d="M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9" />
      {/* the sand: some left at the top, a heap at the bottom */}
      <path
        d="M9.6 7.5h4.8c-.6 1-1.5 1.7-2.4 2.3-.9-.6-1.8-1.3-2.4-2.3zM8.4 21h7.2c0-1.9-1.9-3.2-3.6-3.8-1.7.6-3.6 1.9-3.6 3.8z"
        fill="currentColor"
        stroke="none"
      />
    </StrokeIcon>
  );
}

/** A plane from above, on its way to the right */
export function PlaneIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M22.5 12c0-.9-1.3-1.6-3-1.6h-4.6L9.6 2.5H7.4l2.5 7.9H5.4L3.6 8H1.9l1 4-1 4h1.7l1.8-2.4h4.5l-2.5 7.9h2.2l5.3-7.9h4.6c1.7 0 3-.7 3-1.6z" />
    </svg>
  );
}

/** For finding where the visitor is */
export function LocateIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
    </StrokeIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </StrokeIcon>
  );
}

// Discord logo from Simple Icons (CC0 1.0), https://simpleicons.org/?q=discord
export function DiscordIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

/** The logo's line: the V, 51.62 long, then the W, 101.19 long */
const LOGO_LINE = "M6.5 20 16 44 25.5 20 33.5 44 41.5 20 49.5 44 57.5 20";

/** The site's logo, as in public/logo.svg: a V and a W in one line, the W in
 * front, with a gap between them. Each path is a dash on that line: the V, the
 * violet edge of the W's start, which makes the gap, and the W. Under the mouse
 * they move along the line, and what leaves at its end comes in at its start
 * (Navbar.module.css). The logo is part of the page, since an image file is
 * drawn a moment after the page itself: it would blink on the way from one page
 * to the next. The images in public/ are made from logo.svg. */
export function Logo({ gapClass }: { gapClass?: string }) {
  return (
    <svg
      width={34}
      height={34}
      viewBox="0 0 64 64"
      fill="none"
      stroke-width={4.25}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="32" fill="var(--vw-sign)" />
      <clipPath id="vw-logo-disc">
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g className={gapClass} stroke="#fff" clip-path="url(#vw-logo-disc)">
        <path
          d={LOGO_LINE}
          stroke-dasharray="51.62 101.19"
          stroke-dashoffset={152.81}
        />
        <path
          d={LOGO_LINE}
          stroke="var(--vw-sign)"
          stroke-width={6.75}
          stroke-dasharray="12 140.81"
          stroke-dashoffset={254}
        />
        <path
          d={LOGO_LINE}
          stroke-dasharray="101.19 51.62"
          stroke-dashoffset={254}
        />
      </g>
    </svg>
  );
}

/** The site's name beside the logo, in the letters that the logo's V and W
 * are from: Nunito, semibold (OFL, like the site's own typeface) */
export function Wordmark() {
  return (
    <svg
      viewBox="0 -360 2296 370"
      height="1.1em"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M168 3q-11 0-18-5q-6-5-11-15l-129-292q-4-10-2-17q2-8 8-12q6-4 15-4q11 0 17 5q5 5 9 14l121 281h-18l120-281q5-9 11-14q6-5 16-5q9 0 14 4q6 4 7 12q2 7-3 17l-128 292q-5 10-11 15q-7 5-18 5zM411 3q-11 0-17-7q-7-7-7-20v-187q0-12 7-19q6-7 17-7q12 0 18 7q7 7 7 19v187q0 13-6 20q-7 7-19 7zM411-287q-14 0-22-7q-8-7-8-20q0-13 8-20q8-7 22-7q15 0 23 7q8 7 8 20q0 13-8 20q-8 7-23 7zM586 4q-21 0-43-4q-23-5-41-17q-7-4-9-9q-2-6-2-11q1-6 5-10q3-4 9-5q5-1 11 3q19 10 36 14q18 4 35 4q25 0 38-9q13-9 13-24q0-13-9-20q-8-7-26-11l-45-9q-30-6-45-22q-16-16-16-40q0-22 12-38q12-17 34-26q21-9 50-9q21 0 40 6q18 5 34 16q6 3 8 8q2 6 1 11q-1 6-5 10q-4 4-9 4q-6 1-13-2q-14-9-28-13q-14-4-28-4q-26 0-38 9q-13 10-13 26q0 12 8 19q7 8 24 11l45 9q31 7 47 21q17 15 17 41q0 33-27 52q-26 19-70 19zM811 4q-24 0-44-9q-19-10-30-26q-11-17-11-37q0-26 13-41q13-15 44-22q30-6 82-6h23v29h-23q-34 0-54 4q-20 3-29 11q-8 8-8 22q0 18 12 29q13 12 35 12q18 0 31-9q13-8 21-22q8-15 8-34v-55q0-27-11-39q-12-12-38-12q-16 0-32 4q-17 4-34 13q-9 4-14 2q-6-1-9-6q-4-5-4-11q0-6 3-12q3-6 11-9q21-10 41-14q21-5 39-5q32 0 53 11q21 10 31 30q10 21 10 54v123q0 11-5 18q-6 6-17 6q-11 0-17-6q-6-7-6-18v-31h4q-4 17-14 30q-10 13-26 20q-15 6-35 6zM1113 3q-10 0-17-5q-6-5-11-16l-103-294q-4-13 2-21q6-9 20-9q10 0 16 5q6 5 10 15l93 276h-18l96-275q5-10 11-15q5-6 15-6q9 0 15 6q6 5 10 16l94 274h-16l95-276q3-10 9-15q6-5 16-5q13 0 19 9q6 8 1 21l-104 294q-4 11-10 16q-7 5-17 5q-11 0-18-5q-6-5-10-16l-90-260h10l-91 260q-4 11-10 16q-6 5-17 5zM1567 3q-12 0-18-6q-6-7-6-18v-296q0-12 6-19q6-6 18-6q11 0 18 6q6 7 6 19v133h-7q11-27 34-41q22-14 51-14q28 0 47 11q18 10 27 31q9 21 9 53v123q0 11-6 18q-6 6-18 6q-12 0-18-6q-6-7-6-18v-121q0-30-12-44q-12-14-36-14q-30 0-47 19q-18 18-18 49v111q0 24-24 24zM1929 4q-38 0-66-14q-27-15-43-42q-15-27-15-65q0-36 15-63q15-28 41-43q26-16 59-16q24 0 44 8q19 8 33 23q13 16 20 37q7 22 7 49q0 8-5 12q-4 4-14 4h-161v-30h148l-9 7q0-24-7-41q-7-17-20-26q-14-8-34-8q-23 0-38 10q-16 11-24 29q-8 19-8 44v3q0 42 20 64q20 21 58 21q14 0 30-4q16-4 31-13q8-5 14-4q7 0 11 4q4 4 5 10q1 5-2 11q-3 6-10 11q-17 11-38 17q-22 5-42 5zM2101 3q-12 0-18-6q-6-7-6-18v-192q0-12 6-18q6-7 17-7q12 0 18 7q6 6 6 18v37l-5-8q10-27 33-41q22-14 52-14q28 0 46 11q18 10 28 31q9 21 9 53v123q0 11-7 18q-6 6-17 6q-12 0-19-6q-6-7-6-18v-121q0-30-12-44q-11-14-36-14q-30 0-47 19q-18 18-18 49v111q0 24-24 24z" />
    </svg>
  );
}
