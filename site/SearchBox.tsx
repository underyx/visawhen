import React from "react";
import { SearchIcon } from "../components/icons";
import { scriptUrls } from "./context";
import { TextInput } from "./ui";

// A list page's search box. client/search.ts filters the page's lists
// (SearchList) as the visitor types; without it the page shows every row.

interface Props {
  label: string;
  placeholder: string;
  /** What the rows are: ["consulate", "consulates"] */
  noun: [string, string];
  /** What to try instead, shown when nothing matches */
  hint: string;
}

export function SearchBox({ label, placeholder, noun, hint }: Props) {
  return (
    <div>
      <TextInput
        label={label}
        leftSection={<SearchIcon />}
        type="search"
        placeholder={placeholder}
        autoComplete="off"
        data-search
        data-one={noun[0]}
        data-many={noun[1]}
        data-hint={hint}
      />
      {/* Says what the search found: nothing, with a hint of what to try
          instead, or, for screen readers only, how many rows match. A live
          region that stays on the page, so that screen readers announce each
          change. */}
      <div role="status" />
      <script type="module" async src={scriptUrls("search")[0]} />
    </div>
  );
}
