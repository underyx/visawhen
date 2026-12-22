import localFont from "next/font/local";

// One family for everything: Archivo's width axis gives the headings and the
// estimate stamp their condensed, printed-form look while the body text stays
// at its normal width.
//
// The files in fonts/ are cut from Google Fonts' "latin" file of Archivo with
// fonttools, since every visitor downloads the first one before anything
// else: weights 400 to 850 and widths 68% to 100% are all the site's styles
// use, so a style outside those needs the files cut again.
//
//   fonttools varLib.instancer latin.woff2 wght=400:850 wdth=68:100 -o cut.ttf
//   pyftsubset cut.ttf --flavor=woff2 --unicodes=<the unicode-range below>
//     --layout-features=kern,mark,mkmk,ccmp,locl,tnum,liga,rvrn

// The fallback until a file arrives is Arial, sized like Archivo's normal
// weight in global.css: the metrics next/font works out are of the cut
// files' own default weight, 600, and wider.

/** ASCII and the few other characters the pages use */
const archivo = localFont({
  src: "./fonts/archivo.woff2",
  weight: "400 850",
  declarations: [
    { prop: "font-stretch", value: "68% 100%" },
    {
      prop: "unicode-range",
      value:
        "U+20-7E, U+A0, U+B7, U+E7, U+E9, U+F4, U+FC, U+2013, U+2014, U+2018, U+2019, U+201C, U+201D, U+2026, U+2212",
    },
  ],
  display: "swap",
  adjustFontFallback: false,
});

/** The rest of the "latin" file. A browser downloads it only for a page with
 * one of its characters, such as a new consulate with an "ñ" in its name. */
const archivoMore = localFont({
  src: "./fonts/archivo-more.woff2",
  weight: "400 850",
  declarations: [
    { prop: "font-stretch", value: "68% 100%" },
    {
      prop: "unicode-range",
      value:
        "U+A1-B6, U+B8-E6, U+E8, U+EA-F3, U+F5-FB, U+FD-FF, U+131, U+152-153, U+2BC, U+2C6, U+2DA, U+2DC, U+300-308, U+323, U+201E, U+2022, U+2032-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2215",
    },
  ],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

/** The site's font stack */
export const FONT_FAMILY = `${archivo.style.fontFamily}, ${archivoMore.style.fontFamily}, "Archivo Fallback", system-ui, sans-serif`;
