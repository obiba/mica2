import { describe, expect, it } from 'vitest';
import type { PopulationDto, PopulationDto_DataCollectionEventDto as DceDto } from 'src/models/Mica';
import {
  byWeight,
  cloneEvent,
  dcePeriod,
  fitTabs,
  hasTimeline,
  isValidId,
  moveItem,
  nextId,
  studyTimeline,
} from './studies';

const en = (value: string) => [{ lang: 'en', value }];

function dce(id: string, weight: number, dates: Partial<DceDto>): DceDto {
  return { id, name: en(`DCE ${id}`), description: [], attachments: [], startYear: 2000, weight, ...dates };
}

function population(id: string, weight: number, events: DceDto[]): PopulationDto {
  return { id, name: en(`Population ${id}`), description: [], dataCollectionEvents: events, weight };
}

describe('studies', () => {
  it('generates the next id', () => {
    expect(nextId([])).toBe('1');
    expect(nextId(['1', '2'])).toBe('3');
    expect(nextId(['2', '3', '1'])).toBe('4');
    expect(nextId(['pop9'])).toBe('pop10');
    expect(nextId(['baseline'])).toBe('baseline_1');
  });

  it('validates the ids', () => {
    expect(isValidId('pop_1-a')).toBe(true);
    expect(isValidId('')).toBe(false);
    expect(isValidId('a b')).toBe(false);
    expect(isValidId('a.b')).toBe(false);
    expect(isValidId('a:b')).toBe(false);
  });

  it('orders and moves by weight', () => {
    const items = [
      { id: 'b', weight: 1 },
      { id: 'a', weight: 0 },
      { id: 'c', weight: 2 },
    ];
    expect(byWeight(items).map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(moveItem(items, 0, 1)).toEqual([
      { id: 'b', weight: 0 },
      { id: 'a', weight: 1 },
      { id: 'c', weight: 2 },
    ]);
    expect(moveItem(items, 2, 1).map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });

  it('clones an event with the next ids', () => {
    const source = dce('1', 0, { startYear: 2001, endYear: 2002 });
    const events = cloneEvent(population('1', 0, [source, dce('2', 1, {})]), source, 2);
    expect(events.map((event) => [event.id, event.weight, event.endYear])).toEqual([
      ['1', 0, 2002],
      ['2', 1, undefined],
      ['3', 2, 2002],
      ['4', 3, 2002],
    ]);
    expect(events[2]?.name).not.toBe(source.name);
  });

  it('has a timeline when an event has a start year', () => {
    expect(hasTimeline(undefined)).toBe(false);
    expect(hasTimeline([])).toBe(false);
    expect(hasTimeline([population('p1', 0, [])])).toBe(false);
    expect(hasTimeline([{ ...population('p1', 0, []), dataCollectionEvents: undefined as unknown as DceDto[] }])).toBe(
      false,
    );
    const noStart = { ...dce('d1', 0, {}), startYear: undefined as unknown as number };
    expect(hasTimeline([population('p1', 0, [noStart])])).toBe(false);
    expect(hasTimeline([population('p1', 0, [noStart]), population('p2', 1, [dce('d2', 0, {})])])).toBe(true);
  });

  it('lays out the timeline', () => {
    const today = new Date(2010, 5, 1);
    const timeline = studyTimeline(
      [
        population('2', 1, [dce('1', 0, { startYear: 2005, startMonth: 3, endYear: 2006, endMonth: 2 })]),
        population('1', 0, [
          dce('1', 0, { startYear: 2000, endYear: 2003 }),
          dce('2', 1, { startYear: 2002, startDay: '2002-06-15', endYear: 2004 }),
          dce('3', 2, { startYear: 2004, startMonth: 6 }),
        ]),
        population('3', 2, []),
      ],
      'en',
      today,
    );
    expect(timeline?.min).toEqual(new Date(2000, 0, 1));
    expect(timeline?.max).toEqual(new Date(2011, 0, 1));
    expect(timeline?.populations.map((item) => item.id)).toEqual(['1', '2']);
    const lanes = timeline?.populations[0]?.lanes.map((lane) => lane.map((event) => event.dceId));
    expect(lanes).toEqual([['1'], ['2'], ['3']]);
    const [first, second, third] = (timeline?.populations[0]?.lanes ?? []).map((lane) => lane[0]);
    expect([first?.start, first?.end, first?.ongoing]).toEqual([new Date(2000, 0, 1), new Date(2003, 11, 31), false]);
    expect(second?.start).toEqual(new Date(2002, 5, 15));
    expect([third?.start, third?.end, third?.ongoing]).toEqual([new Date(2004, 5, 1), new Date(2010, 11, 31), true]);
    expect(timeline?.populations[1]?.lanes[0]?.[0]?.end).toEqual(new Date(2006, 1, 28));
    expect(studyTimeline([population('1', 0, [])], 'en')).toBeUndefined();
  });

  it('draws an event that ends before it starts at its start only', () => {
    const timeline = studyTimeline(
      [
        population('1', 0, [
          dce('1', 0, { startYear: 2020, endYear: 2010 }),
          dce('2', 1, { startYear: 2021, startMonth: 3, endYear: 2021, endMonth: 1 }),
        ]),
      ],
      'en',
    );
    const [first, second] = timeline?.populations[0]?.lanes.flat() ?? [];
    expect([first?.start, first?.end]).toEqual([new Date(2020, 0, 1), new Date(2020, 11, 31)]);
    expect([second?.start, second?.end]).toEqual([new Date(2021, 2, 1), new Date(2021, 2, 31)]);
    expect([timeline?.min, timeline?.max]).toEqual([new Date(2020, 0, 1), new Date(2022, 0, 1)]);
  });

  it('stacks the events in their order', () => {
    const timeline = studyTimeline(
      [
        population('1', 0, [
          dce('1', 0, { startYear: 2000, endYear: 2001 }),
          dce('2', 1, { startYear: 2001, endYear: 2003 }),
          dce('3', 2, { startYear: 2004, endYear: 2004 }),
          dce('4', 3, { startYear: 2002, endYear: 2002 }),
        ]),
      ],
      'en',
    );
    // DCE 3 follows DCE 2 in its lane; DCE 4 does not go back to the room left in the first lane
    const lanes = timeline?.populations[0]?.lanes.map((lane) => lane.map((event) => event.dceId));
    expect(lanes).toEqual([['1'], ['2', '3'], ['4']]);
  });

  it('never stacks an event before the last one of its lane', () => {
    const lanesOf = (events: DceDto[]) =>
      studyTimeline([population('1', 0, events)], 'en')?.populations[0]?.lanes.map((lane) =>
        lane.map((event) => event.dceId),
      );
    // an earlier date opens a new lane, though it overlaps nothing
    expect(
      lanesOf([dce('A', 0, { startYear: 2010, endYear: 2012 }), dce('B', 1, { startYear: 1995, endYear: 1996 })]),
    ).toEqual([['A'], ['B']]);
    // D follows C in the last lane, it does not go back to B's lane
    expect(
      lanesOf([
        dce('A', 0, { startYear: 2000, endYear: 2005 }),
        dce('B', 1, { startYear: 2006, endYear: 2008 }),
        dce('C', 2, { startYear: 2001, endYear: 2003 }),
        dce('D', 3, { startYear: 2009, endYear: 2010 }),
      ]),
    ).toEqual([
      ['A', 'B'],
      ['C', 'D'],
    ]);
  });
});

describe('fitTabs', () => {
  const layout = (available: number, tabs = [100, 100, 100, 100, 100]) => ({ tabs, available, more: 80, gap: 20 });

  it('shows every tab when they all fit, without the More button', () => {
    expect(fitTabs(layout(500), 4)).toEqual([0, 1, 2, 3, 4]);
    expect(fitTabs(layout(500, []), 0)).toEqual([]);
  });

  it('shows the tabs that fit beside the More button', () => {
    expect(fitTabs(layout(499), 0)).toEqual([0, 1, 2, 3]);
    expect(fitTabs(layout(400), 2)).toEqual([0, 1, 2]);
  });

  it('puts the selected tab in the last slot, after a gap', () => {
    // 400 - 80 = 320: two tabs, the gap and the selected tab fit
    expect(fitTabs(layout(400), 4)).toEqual([0, 1, 4]);
    // 399 - 80 = 319: they do not, one tab does
    expect(fitTabs(layout(399), 4)).toEqual([0, 4]);
    // the tab after the last that fits: the one it replaces is left out, a gap marks it
    expect(fitTabs(layout(380), 3)).toEqual([0, 3]);
  });

  it('shows at least one tab, the selected one, when none fits', () => {
    expect(fitTabs(layout(100), 0)).toEqual([0]);
    expect(fitTabs(layout(100), 3)).toEqual([3]);
    expect(fitTabs(layout(100, [300, 100]), 1)).toEqual([1]);
  });

  it('ignores a selected index out of range', () => {
    expect(fitTabs(layout(400), -1)).toEqual([0, 1, 2]);
    expect(fitTabs(layout(100), 9)).toEqual([0]);
  });
});

describe('dcePeriod', () => {
  it('formats the start and end dates, the end when ongoing', () => {
    expect(dcePeriod(dce('1', 0, { startMonth: 3, endYear: 2012 }), 'ongoing')).toBe('2000-03 – 2012');
    expect(dcePeriod(dce('1', 0, { startDay: '2000-03-15' }), 'ongoing')).toBe('2000-03-15 – ongoing');
  });
});
