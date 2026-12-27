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

/** The site's logo, as in public/logo.svg. It is part of the page, since an
 * image file is drawn a moment after the page itself: the logo would blink on
 * the way from one page to the next. */
export function Logo() {
  return (
    <svg
      width={32}
      height={32}
      viewBox="0 0 512 513"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="256" cy="256.8" r="256" fill="#694D85" />
      <path
        d="M117 360.6C108.4 360.6 101.9 355.8 97.5 346.1L20 158C19.4 156.4 19 154.6 19 152.7C19 148.3 20.3 144.9 22.8 142.3C25.3 139.6 28.8 138.3 33.2 138.3C36.1 138.3 38.7 139.2 41 141.1C43.5 142.8 45.4 145.1 46.7 148L120.5 332L194.2 148C195.5 145.1 197.3 142.8 199.6 141.1C202.1 139.2 204.8 138.3 207.8 138.3C212.1 138.3 215.6 139.6 218.1 142.3C220.6 144.9 221.9 148.3 221.9 152.7C221.9 154.6 221.6 156.4 220.9 158L143.4 346.1C139 355.8 132.5 360.6 123.9 360.6H117ZM275.4 360.6C271.2 360.6 267.4 359.4 264.1 357.1C260.9 354.6 258.5 351 256.8 346.4L195.3 157.4C194.7 155.1 194.4 153.3 194.4 152.1C194.1 148.1 195.3 144.9 197.8 142.3C200.5 139.6 204 138.3 208.2 138.3C211.5 138.3 214.4 139.3 217 141.4C219.5 143.5 221.3 146.2 222.3 149.6L275.1 322.9L328.1 150.2C329.2 146.6 331.2 143.8 334.1 141.7C337.2 139.4 340.7 138.3 344.4 138.3C348.2 138.3 351.6 139.4 354.5 141.7C357.6 143.8 359.7 146.6 360.8 150.2L413.8 322.9L466.6 149.6C467.6 146.2 469.4 143.5 471.9 141.4C474.4 139.3 477.4 138.3 480.7 138.3C484.9 138.3 488.3 139.6 490.8 142.3C493.5 144.9 494.7 148.1 494.5 152.1C494.5 153.3 494.2 155.1 493.6 157.4L432.1 346.4C430.4 351 427.9 354.6 424.5 357.1C421.4 359.4 417.7 360.6 413.5 360.6C409.3 360.6 405.5 359.3 401.9 356.8C398.6 354.1 396.3 350.6 395 346.4L344.4 186.3L293.9 346.4C292.6 350.6 290.2 354.1 286.7 356.8C283.3 359.3 279.6 360.6 275.4 360.6Z"
        fill="white"
      />
      <path
        d="M241.8 313.1L183.3 133.8"
        stroke="#694D85"
        stroke-width="8"
        stroke-linecap="square"
      />
    </svg>
  );
}
