import { hydrate, render } from "preact";
import {
  EMPTY_INPUTS,
  inputsFromHash,
  inputsToHash,
  type TimelineInputs,
} from "../../components/timeline/inputs";
import {
  pathBySlug,
  pathMilestones,
  type PathSpec,
} from "../../components/timeline/paths";
import {
  type PlannerData,
  PlannerForm,
  PlannerSteps,
} from "../../components/Planner";
import { unpackProps } from "../props";
import { withIds } from "./hydrate";
import { turnAnswer } from "./motion";

// The timeline pages' script: renders the form and the steps (Planner.tsx)
// again whenever an answer changes. The answers live in the page's address,
// after the #, so that a filled-in timeline can be bookmarked or shared: they
// are read on arrival, and when the address is edited, and written on every
// change, without adding to the browser's history.

export function start(main: HTMLElement) {
  const byId = (id: string) => main.querySelector(`#${id}`) as HTMLElement;
  const form = byId("planner-form");
  const steps = byId("planner-steps");
  const { slug, data, today } = unpackProps<PlannerData>(
    byId("planner-data").textContent,
  );
  const path = pathBySlug(slug) as PathSpec;
  const allowed = {
    milestone: pathMilestones(path).map(({ id }) => id),
    post: (data.posts ?? data.appointments?.posts ?? []).map(
      (post) => post.slug,
    ),
    office: (data.offices ?? []).map((office) => office.slug),
    category: (data.bulletin?.categories ?? []).map(({ key }) => key),
    area: (data.bulletin?.areas ?? []).map(({ key }) => key),
  };

  let inputs = EMPTY_INPUTS;

  function draw(put: typeof render) {
    const planner = { path, data, today, inputs };
    put(withIds("form-", PlannerForm, { ...planner, set }), form);
    put(withIds("steps-", PlannerSteps, planner), steps);
  }

  function set(patch: Partial<TimelineInputs>) {
    inputs = { ...inputs, ...patch };
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search + inputsToHash(inputs),
    );
    turnAnswer(main, () => draw(render));
  }

  function read() {
    inputs = inputsFromHash(location.hash, allowed);
    draw(render);
  }

  // what was picked before this script arrived
  const picked: Partial<TimelineInputs> = {};
  for (const { name, value } of form.querySelectorAll("select"))
    if (name !== "" && value !== "")
      picked[name as keyof TimelineInputs] = value;

  draw(hydrate);
  if (location.hash === "" && Object.keys(picked).length > 0) set(picked);
  else read();
  main.addEventListener("hashchange", read);
}
