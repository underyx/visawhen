import { Stack, Text, Title } from "@mantine/core";
import Head from "next/head";
import React from "react";
import { ListRow, ListRows } from "../components/ListRow";

// What the Worker serves for every address with no page (wrangler.jsonc's
// not_found_handling): an old link or a typo, most often from a search
// engine or a forum post, so it says where to look instead.

const PLACES = [
  { href: "/", title: "Your case, step by step", text: "Pick your path." },
  {
    href: "/uscis",
    title: "USCIS processing times",
    text: "Find your form, such as I-130.",
  },
  {
    href: "/nvc",
    title: "National Visa Center wait times",
    text: "Case creation and document review.",
  },
  {
    href: "/consulates",
    title: "Consulate interview queues",
    text: "Find your embassy or consulate.",
  },
  {
    href: "/visa-bulletin",
    title: "Visa Bulletin dates",
    text: "Find your category.",
  },
];

const TITLE = "Page not found";

export default function NotFound() {
  return (
    <Stack gap="xl">
      <Head>
        <title>{`${TITLE} | VisaWhen`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      <Stack gap="xs">
        <Title order={1}>{TITLE}</Title>
        <Text size="lg">
          This page does not exist, or it has moved. Look for it here:
        </Text>
      </Stack>
      <ListRows>
        {PLACES.map(({ href, title, text }) => (
          <ListRow
            key={href}
            href={href}
            label={
              <>
                <Text fw={600}>{title}</Text>
                <Text size="sm" c="dimmed">
                  {text}
                </Text>
              </>
            }
          />
        ))}
      </ListRows>
    </Stack>
  );
}
