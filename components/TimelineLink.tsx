import { ListRow, ListRows } from "./ListRow";
import { EMPTY_INPUTS, inputsToHash } from "./timeline/inputs";

/** The row that leads from a page about one step to the timeline of the whole
 * path. On a consulate's page the link opens the timeline with the consulate
 * already chosen (`post`). */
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
    <ListRows>
      <ListRow
        href={`/timeline/spouse-abroad${hash}`}
        label={<strong>See your whole timeline</strong>}
        detail={`Spouse, parent or child of a US citizen${
          post === undefined ? "" : `, interview in ${post.name}`
        }`}
      />
    </ListRows>
  );
}
