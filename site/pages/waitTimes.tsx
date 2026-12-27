import { getWaitTimes, type WaitTimes } from "../../api/waitTimes";
import { Choices, ChoiceTabs } from "../../components/Choice";
import { formatDate, formatShortDate } from "../../components/dates";
import { GLOBAL_VISA_WAIT_TIMES_URL } from "../../components/links";
import {
  ListItem,
  ListRows,
  PlaceLabel,
  RowFigure,
} from "../../components/ListRow";
import { PolicyNews } from "../../components/PolicyBanner";
import { SearchBox } from "../../components/SearchBox";
import { Anchor, Stack, Text, Title } from "../../components/ui";
import { formatWait } from "../../components/waitTimes";
import { Head } from "../context";
import type { Page } from "../render";

// The wait for an interview for a temporary visa at each embassy and
// consulate. One list for all the visas, whose figures the tabs change, so
// that a search stays when the visitor picks another visa.

const PATH = "/visa-wait-times";

const VISAS = [
  { key: "visitor", name: "Visitor", codes: "B-1 and B-2 visas" },
  {
    key: "student",
    name: "Student",
    codes: "F, M and J visas, for students and exchange visitors",
  },
  { key: "work", name: "Work", codes: "H, L, O, P and Q visas" },
  {
    key: "crew",
    name: "Crew",
    codes: "C and D visas, for crew and for transit",
  },
] as const;

export async function pages(): Promise<Page[]> {
  return [
    {
      path: PATH,
      render: async () => <VisaWaitTimes {...await getWaitTimes()} />,
    },
  ];
}

function VisaWaitTimes({ asOf, posts }: WaitTimes) {
  return (
    <Stack gap="xl">
      <Head
        title="US visa appointment wait times: B1/B2, F-1, J-1 and H-1B"
        description={`How long you wait for a US visa interview at each embassy and consulate, for visitor (B1/B2), student (F, M, J), work (H, L, O, P, Q) and crew visas. From the State Department’s update of ${formatShortDate(asOf)}.`}
        path={PATH}
      />
      <Stack gap="xs">
        <Title order={1}>Visa appointment wait times</Title>
        <Text size="lg">
          How soon you can get an interview for a temporary visa, on{" "}
          {formatDate(asOf)}
        </Text>
      </Stack>
      <PolicyNews page={PATH} />
      <ChoiceTabs name="visa" label="Your visa" options={VISAS} around>
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            <Choices name="visa" options={VISAS} inline>
              {({ codes }) => codes}
            </Choices>
          </Text>
          <SearchBox
            label="Find your embassy or consulate"
            placeholder="e.g. Mumbai or India"
            noun={["embassy or consulate", "embassies or consulates"]}
            hint="Try the city or the country, such as Mumbai or India."
          />
          <ListRows limit={`Show all ${posts.length} places`}>
            {posts.map(({ name, country, waits }) => (
              <ListItem
                key={name}
                label={<PlaceLabel name={name} region={country} />}
                figure={
                  <Choices name="visa" options={VISAS}>
                    {({ key }) => (
                      <RowFigure
                        value={formatWait(waits[key])}
                        note={
                          key === "visitor" && waits.visitorAverage !== null
                            ? `average: ${formatWait(waits.visitorAverage)}`
                            : undefined
                        }
                      />
                    )}
                  </Choices>
                }
              />
            ))}
          </ListRows>
        </Stack>
      </ChoiceTabs>
      <Stack gap="xs">
        <Text size="sm" c="dimmed">
          The wait is the time until the next free appointment. New appointments
          open often, so you may find an earlier one.
        </Text>
        <Text size="sm" c="dimmed">
          Average: how long people who had a visitor visa interview in the month
          before had waited. Only some places have this number.
        </Text>
        <Text size="sm" c="dimmed">
          No data: the State Department gives no number. The embassy or
          consulate may not offer these interviews now.
        </Text>
        <Text size="sm" c="dimmed">
          From the State Department&rsquo;s{" "}
          <Anchor
            href={GLOBAL_VISA_WAIT_TIMES_URL}
            target="_blank"
            rel="noopener"
          >
            Global Visa Wait Times
          </Anchor>
          , updated about once a month.
        </Text>
      </Stack>
    </Stack>
  );
}
