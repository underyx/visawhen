// What the shared components' "react" stands for in this build: the parts of
// Preact they use
import { createElement, Fragment } from "preact";

export { createElement, Fragment } from "preact";
export * from "preact/hooks";
const React = { createElement, Fragment };
export default React;
