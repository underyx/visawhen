import type { ComponentType, FunctionComponent } from "preact";
import { useContext } from "preact/hooks";
import Consulate from "../components/ConsulateChart";
import Nvc from "../components/NvcChart";
import {
  OutcomesChart as Outcomes,
  WaitChart as Wait,
} from "../components/UscisChart";
import VisaBulletin from "../components/VisaBulletinChart";
import { OutOfView, scriptUrls } from "./context";
import { packProps } from "./props";

// Islands: the parts of a page that a script redraws in the browser. Each is
// a component that the build renders into the page's HTML as it does any
// other, with its props beside it as JSON, and that the browser renders again,
// with Preact, when it comes near the screen (client/page.ts). An island has
// an entry in client/islands/ under the same name. Everything else on the
// pages stays the HTML the build wrote.

/** JSON as it can go in a <script> tag: no "</script>" can end it early */
export function escapeScript(json: string): string {
  return json.replaceAll("<", "\\u003c");
}

function island<P extends object>(
  name: string,
  Component: ComponentType<P>,
): FunctionComponent<P> {
  return function Island(props: P) {
    // what is out of view is left to the browser, which keeps the page small
    const outOfView = useContext(OutOfView);
    return (
      <>
        <div
          data-island={scriptUrls(name).join(" ")}
          style={outOfView ? { minHeight: "24rem" } : undefined}
        >
          {!outOfView && <Component {...props} />}
        </div>
        <script
          type="application/json"
          dangerouslySetInnerHTML={{ __html: escapeScript(packProps(props)) }}
        />
      </>
    );
  };
}

export const ConsulateChart = island("ConsulateChart", Consulate);
export const NvcChart = island("NvcChart", Nvc);
export const VisaBulletinChart = island("VisaBulletinChart", VisaBulletin);
export const OutcomesChart = island("OutcomesChart", Outcomes);
export const WaitChart = island("WaitChart", Wait);
