import { sortBy } from "../../../components/sortBy";
import React from "react";
import { getActiveForms, getData, newestQuarter } from "../../../api/uscis";
import {
  categoryRanges,
  formatRangeMonths,
  headlineRange,
} from "../../../components/estimate";
import {
  cleanData,
  formatCount,
  quarterLabel,
  toPoints,
} from "../../../components/uscis";
import {
  CodeLabel,
  ListRow,
  ListRows,
  RowFigure,
} from "../../../components/ListRow";
import { normalize } from "../../../components/search";
import {
  DOL_PROCESSING_TIMES_URL,
  USCIS_PROCESSING_TIMES_URL,
} from "../../../components/links";
import { FORM_SEARCH_TERMS } from "../../../api/searchTerms";
import { Head } from "../../context";
import type { Page } from "../../render";
import { SearchBox } from "../../SearchBox";
import { Anchor, Highlight, Stack, Text, Title } from "../../ui";

interface FormSummary {
  slug: string;
  form: string;
  title: string;
  /** What people call it, which the row leads with: "Work permit (EAD)" */
  aka: string | null;
  /** More words and phrases the search box finds it by */
  keywords: string[];
  category: string;
  pending: number | null;
  /** What to expect if filing today in the form's main category, "11-22
   * mo", "priority date" when that depends on the Visa Bulletin, or null */
  badge: string | null;
  /** The category the badge is for, when the form has more than one */
  badgeCategory: string | null;
  officeCount: number;
}

interface Props {
  forms: FormSummary[];
  latestLabel: string;
  totalPending: number;
}

const CATEGORY_ORDER = [
  "Family Based",
  "Lawful Permanent Residence",
  "Citizenship and Nationality",
  "Employment Based",
  "Humanitarian",
  "Other",
  "Supplemental Processing",
];

/** The headings the forms are listed under: USCIS's category names in plain
 * words. A category not here keeps USCIS's name. */
const CATEGORY_HEADINGS: Record<string, string> = {
  "Family Based": "Family",
  "Lawful Permanent Residence": "Green card",
  "Citizenship and Nationality": "Citizenship",
  "Employment Based": "Work",
};

export async function pages(): Promise<Page[]> {
  return [
    { path: "/uscis", render: async () => <Forms {...await getProps()} /> },
  ];
}

async function getProps(): Promise<Props> {
  const data = cleanData(await getData());
  const forms = getActiveForms(data).map((form) => {
    const points = toPoints(data.periods, form.quarters);
    const latest = points[points.length - 1];
    const ranges = categoryRanges(form);
    const headline = headlineRange(ranges, form.form);
    return {
      slug: form.slug,
      form: form.form,
      title: form.title,
      aka: FORM_SEARCH_TERMS[form.form]?.aka ?? null,
      keywords: FORM_SEARCH_TERMS[form.form]?.keywords ?? [],
      category: form.category ?? "Other",
      pending: latest.pending,
      badge:
        headline !== null
          ? formatRangeMonths(headline.q[1], headline.q[3], "mo")
          : ranges.some(
                ({ priorityDate, suppressed }) =>
                  priorityDate && suppressed === null,
              )
            ? "priority date"
            : null,
      badgeCategory:
        headline !== null && headline.name !== form.form ? headline.name : null,
      officeCount: form.offices.length,
    };
  });
  const latestPeriod = data.periods.find(
    (period) => period.quarter === newestQuarter(data),
  );
  return {
    forms,
    latestLabel: latestPeriod ? quarterLabel(latestPeriod) : "",
    totalPending: forms.reduce((sum, form) => sum + (form.pending ?? 0), 0),
  };
}

/** What a visitor who searches for one of the Department of Labor's own
 * decisions types: PERM labor certification and prevailing wage
 * determinations. People look for them here. */
const DOL_WORDS = [
  "pwd",
  "perm",
  "laborcertification",
  "prevailingwage",
  "eta9089",
  "9089",
];

function Forms({ forms, latestLabel, totalPending }: Props) {
  const byCategory = Map.groupBy(forms, ({ category }) => category);
  const groups = sortBy([...byCategory], ([category]) => {
    const index = CATEGORY_ORDER.indexOf(category);
    return index === -1 ? CATEGORY_ORDER.length : index;
  }).map(([category, items]) => ({
    category,
    items: sortBy(
      items,
      ({ pending }) => -(pending ?? 0),
      ({ form }) => form,
    ),
  }));

  const description = `USCIS had ${formatCount(
    totalPending,
  )} applications and petitions pending at the end of ${latestLabel}. See how fast it is deciding yours, form by form.`;

  return (
    <Stack gap="xl">
      <Head
        title="USCIS processing times by form"
        description={description}
        path="/uscis"
      />
      <Stack gap="xs">
        <Title order={1}>USCIS processing times by form</Title>
        <Text size="lg">
          USCIS&rsquo;s own numbers, form by form. Newest: {latestLabel}.
        </Text>
      </Stack>
      <SearchBox
        label="Find your form"
        placeholder="e.g. I-485 or work permit"
        noun={["form", "forms"]}
        hint="Try a form number, such as I-130, or words such as green card or work permit."
      />
      <Text size="xs" c="dimmed">
        Ranges: how long a decision will most likely take if you file today. For
        your own case, also check USCIS&rsquo;s{" "}
        <Anchor
          href={USCIS_PROCESSING_TIMES_URL}
          target="_blank"
          rel="noopener"
        >
          processing times tool
        </Anchor>
        .
      </Text>
      <Text size="sm" data-search-words={DOL_WORDS.join(" ")} hidden>
        PERM and prevailing wage decisions are the Department of Labor&rsquo;s,
        not USCIS&rsquo;s: see{" "}
        <Anchor href={DOL_PROCESSING_TIMES_URL} target="_blank" rel="noopener">
          its processing times
        </Anchor>
        . After PERM, the employer files the I-140 with USCIS.
      </Text>
      {groups.map(({ category, items }) => (
        <Stack gap="sm" key={category} data-group>
          <Title order={2}>{CATEGORY_HEADINGS[category] ?? category}</Title>
          <ListRows>
            {items.map(
              ({
                slug,
                form,
                title,
                aka,
                keywords,
                badge,
                badgeCategory,
                officeCount,
              }) => (
                <ListRow
                  key={slug}
                  href={`/uscis/${slug}`}
                  coded
                  // each field on its own, so that no match spans two of them
                  // ("EAD" in "relative" + "adoption")
                  find={[`${form} ${title}`, aka ?? "", ...keywords]
                    .map(normalize)
                    .join("|")}
                  rightSection={
                    badge !== null && (
                      <RowFigure
                        value={badge}
                        note={badgeCategory ?? undefined}
                      />
                    )
                  }
                  label={
                    <CodeLabel
                      code={form}
                      name={aka ?? title}
                      term=""
                      note={
                        // by office: the pages with a list of offices
                        aka === null && officeCount === 0 ? undefined : (
                          <>
                            {aka !== null && (
                              <Highlight highlight="" component="span" inherit>
                                {title}
                              </Highlight>
                            )}
                            {aka !== null && officeCount > 0 && " · "}
                            {officeCount > 0 && "by field office"}
                          </>
                        )
                      }
                    />
                  }
                />
              ),
            )}
          </ListRows>
        </Stack>
      ))}
    </Stack>
  );
}
