import type { PopulationDto, PopulationDto_DataCollectionEventDto as DceDto } from 'src/models/Mica';
import { localized } from 'src/utils/persons';

/** the characters an id of a population or of a data collection event cannot have (legacy `ERRONEOUS_ID_CHARS`) */
const INVALID_ID_CHARS = /[;,\\/?:@&%=+$.!`~*'( ){}[\]<>^#]/;

export function isValidId(id: string): boolean {
  return id !== '' && !INVALID_ID_CHARS.test(id);
}

/** a copy of the items ordered by weight, the ones without weight first (stable) */
export function byWeight<T extends { weight?: number | undefined }>(items: T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0));
}

/** the dates of an event, `2010-03 – 2012` or `2010 – ongoing` */
export function dcePeriod(dce: DceDto, ongoing: string): string {
  const date = (year: number | undefined, month: number | undefined, day: string | undefined) =>
    day ?? (month ? `${year}-${String(month).padStart(2, '0')}` : `${year}`);
  const end = dce.endYear ? date(dce.endYear, dce.endMonth, dce.endDay) : ongoing;
  return `${date(dce.startYear, dce.startMonth, dce.startDay)} – ${end}`;
}

/** the next id after the last one: its trailing number incremented (else `_1` appended), not already used */
export function nextId(ids: string[]): string {
  let id = ids[ids.length - 1] ?? '0';
  do {
    const match = /[0-9]+$/.exec(id);
    id = match ? id.slice(0, match.index) + (parseInt(match[0], 10) + 1) : `${id}_1`;
  } while (ids.includes(id));
  return id;
}

/** the items ordered by weight with the one at index moved by delta, the weights renumbered */
export function moveItem<T extends { weight?: number | undefined }>(items: T[], index: number, delta: number): T[] {
  const ordered = byWeight(items);
  const to = index + delta;
  if (index >= 0 && index < ordered.length && to >= 0 && to < ordered.length) {
    ordered.splice(to, 0, ...ordered.splice(index, 1));
  }
  return ordered.map((item, weight) => ({ ...item, weight }));
}

/** the widths of a row of tabs and of the controls shown when some tabs do not fit, in pixels */
export interface TabsLayout {
  /** the width of each tab, in order */
  tabs: number[];
  /** the width the row has */
  available: number;
  /** the width of the button that lists every tab */
  more: number;
  /** the width of the mark between two tabs that are not consecutive */
  gap: number;
}

/**
 * The indexes of the tabs shown in a row, in order: all of them when they fit, else as many as fit
 * beside the More button, the selected one always shown, in the last slot when it is not among them.
 */
export function fitTabs(layout: TabsLayout, selected: number): number[] {
  const { tabs, available, more, gap } = layout;
  const total = tabs.reduce((sum, width) => sum + width, 0);
  if (total <= available) return tabs.map((_, index) => index);

  const room = available - more;
  const shown: number[] = [];
  let used = 0;
  for (const width of tabs) {
    if (used + width > room) break;
    shown.push(shown.length);
    used += width;
  }
  if (selected < 0 || selected >= tabs.length || shown.includes(selected)) {
    return shown.length > 0 || tabs.length === 0 ? shown : [0];
  }
  // the selected tab comes after the shown ones: a gap marks the tabs left out between them
  const width = tabs[selected] ?? 0;
  const gapBefore = () => (selected > shown.length ? gap : 0);
  while (shown.length > 0 && used + gapBefore() + width > room) {
    used -= tabs[shown.pop() ?? 0] ?? 0;
  }
  return [...shown, selected];
}

/** the population's events with count copies of one added after the last, with the next ids */
export function cloneEvent(population: PopulationDto, dce: DceDto, count: number): DceDto[] {
  const events = byWeight(population.dataCollectionEvents);
  const ids = events.map((event) => event.id ?? '');
  const last = events.length === 0 ? -1 : (events[events.length - 1]?.weight ?? events.length - 1);
  for (let i = 1; i <= count; i++) {
    const id = nextId(ids);
    ids.push(id);
    events.push({ ...(JSON.parse(JSON.stringify(dce)) as DceDto), id, weight: last + i });
  }
  return events;
}

function parseDay(day: string | undefined): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}

export interface TimelineEvent {
  populationId: string;
  dceId: string;
  label: string;
  start: Date;
  end: Date;
  /** no end year: the event runs up to the current year */
  ongoing: boolean;
}

export interface TimelinePopulation {
  id: string;
  label: string;
  /** the events in order: the next one in the last lane when it starts after the lane's last event ends, else in a new lane */
  lanes: TimelineEvent[][];
}

export interface Timeline {
  /** first day of the first year */
  min: Date;
  /** first day of the year after the last one */
  max: Date;
  populations: TimelinePopulation[];
}

/** an event of the populations is on the timeline (it has a start year) */
export function hasTimeline(populations: PopulationDto[] | undefined): boolean {
  return (populations ?? []).some((population) => (population.dataCollectionEvents ?? []).some((dce) => dce.startYear));
}

/**
 * The timeline of the populations' data collection events (legacy `mica-study-timeline`): the day
 * when set, else the start of the start month (or year) and the end of the end month (or year); the
 * events without end year end with the current year. Undefined when there is no event.
 */
export function studyTimeline(populations: PopulationDto[], lang: string, today = new Date()): Timeline | undefined {
  const currentYear = today.getFullYear();
  const result = byWeight(populations).map((population) => {
    const lanes: TimelineEvent[][] = [];
    byWeight(population.dataCollectionEvents)
      .filter((dce) => dce.startYear)
      .forEach((dce) => {
        const endYear = dce.endYear ?? Math.max(currentYear, dce.startYear);
        const start = parseDay(dce.startDay) ?? new Date(dce.startYear, (dce.startMonth ?? 1) - 1, 1);
        const end = parseDay(dce.endDay) ?? new Date(endYear, dce.endMonth ?? 12, 0);
        const event: TimelineEvent = {
          populationId: population.id ?? '',
          dceId: dce.id ?? '',
          label: localized(dce.name, lang),
          start,
          // an event that ends before it starts (an entry error) is drawn over its start month (or year) only
          end: end < start ? new Date(dce.startYear, dce.startMonth ?? 12, 0) : end,
          ongoing: !dce.endYear,
        };
        // the events keep their order: an event joins the last lane after its last event, never an
        // earlier lane with room, and never before the last event (an earlier date opens a new lane)
        const lane = lanes.at(-1);
        const last = lane?.at(-1);
        if (lane && last && last.end < event.start) lane.push(event);
        else lanes.push([event]);
      });
    return { id: population.id ?? '', label: localized(population.name, lang), lanes };
  });
  const events = result.flatMap((population) => population.lanes.flat());
  if (events.length === 0) return undefined;
  const minYear = Math.min(...events.map((event) => event.start.getFullYear()));
  const maxYear = Math.max(...events.map((event) => event.end.getFullYear()));
  return {
    min: new Date(minYear, 0, 1),
    max: new Date(maxYear + 1, 0, 1),
    populations: result.filter((population) => population.lanes.length > 0),
  };
}
