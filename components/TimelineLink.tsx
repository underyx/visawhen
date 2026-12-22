import { Anchor, Text } from "@mantine/core";
import Link from "next/link";
import React from "react";
import { EMPTY_INPUTS, inputsToHash } from "./timeline/inputs";

/** The line that leads from a page about one step to the timeline of the
 * whole path, as the USCIS form pages' "The spouse visa timeline puts the
 * whole wait as dates" does. On a consulate's page the link opens the
 * timeline with the consulate already chosen (`post`). */
export default function TimelineLink({
  post,
}: {
  post?: { slug: string; name: string };
}) {
  const hash =
    post === undefined
      ? ""
      : inputsToHash({ ...EMPTY_INPUTS, post: post.slug });
  return (
    <Text>
      The{" "}
      <Anchor component={Link} href={`/timeline/spouse-abroad${hash}`}>
        spouse, parent and child visa timeline
        {post !== undefined && ` for ${post.name}`}
      </Anchor>{" "}
      puts the whole wait as dates.
    </Text>
  );
}
