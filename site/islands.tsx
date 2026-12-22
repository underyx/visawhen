import React from "react";
import Consulate from "../components/ConsulateChart";
import Nvc from "../components/NvcChart";
import VisaBulletin from "../components/VisaBulletinChart";
import { scriptUrls } from "./context";

// Islands: the parts of a page that a script redraws in the browser. Each is
// a component that the build renders into the page's HTML as it does any
// other, with its props beside it as JSON, and that the browser renders again,
// with Preact, when it comes near the screen (client/page.ts). An island has
// an entry in client/islands/ under the same name. Everything else on the
// pages stays the HTML the build wrote.

/** JSON that can go in a <script> tag: no "</script>" can end it early */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

function island<P extends object>(
  name: string,
  Component: React.ComponentType<P>,
): React.FunctionComponent<P> {
  return function Island(props: P) {
    return (
      <>
        <div data-island={scriptUrls(name).join(" ")}>
          <Component {...props} />
        </div>
        <script
          type="application/json"
          dangerouslySetInnerHTML={{ __html: scriptJson(props) }}
        />
      </>
    );
  };
}

export const ConsulateChart = island("ConsulateChart", Consulate);
export const NvcChart = island("NvcChart", Nvc);
export const VisaBulletinChart = island("VisaBulletinChart", VisaBulletin);
