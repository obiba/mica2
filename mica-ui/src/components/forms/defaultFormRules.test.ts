import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ruleEngine } from '@obiba/quasar-ui-json-form';

// The default forms of mica-core and the Mica translations of mica-webapp, as the server sends them.
// Plain paths: under jsdom, the global URL is not one that node:fs accepts.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const CONFIG = resolve(ROOT, 'mica-core/src/main/resources/config');
const I18N = resolve(ROOT, 'mica-webapp/src/main/resources/i18n');

type Json = Record<string, unknown>;

function read(base: string, path: string): Json {
  return JSON.parse(readFileSync(resolve(base, path), 'utf-8')) as Json;
}

interface Rule {
  expr: string;
  message: string;
}

/** the validation rules of the control of a scope, in a UI schema */
function rulesOf(uischema: unknown, scope: string): Rule[] {
  if (Array.isArray(uischema)) return uischema.flatMap((element) => rulesOf(element, scope));
  if (uischema === null || typeof uischema !== 'object') return [];
  const element = uischema as Json;
  if (element.scope === scope) return ((element.rules as Json | undefined)?.validation as Rule[] | undefined) ?? [];
  return rulesOf(element.elements, scope);
}

/** the single validation rule of a control, the form must have exactly one */
function ruleOf(path: string, scope: string): Rule {
  const rules = rulesOf(read(CONFIG, path), scope);
  expect(rules, `${path} ${scope}`).toHaveLength(1);
  return rules[0] as Rule;
}

/** the property of a schema at a dotted path */
function propertyOf(path: string, property: string): Json {
  let node = read(CONFIG, path);
  for (const key of property.split('.')) node = (node.properties as Json)[key] as Json;
  return node;
}

/** true when the rule passes on the data: the rule message is shown when it fails */
function passes(rule: Rule, data: Json): boolean {
  return ruleEngine.evaluate(rule.expr, data) === true;
}

describe('the default forms', () => {
  describe('study and initiative years', () => {
    const forms = [
      ['study-form/collection-schema.json', 'study-form/collection-uischema.json'],
      ['study-form/harmonization-schema.json', 'study-form/harmonization-uischema.json'],
    ];

    it.each(forms)('%s: years between 1900 and 2500', (schema) => {
      for (const year of ['startYear', 'endYear']) {
        expect(propertyOf(schema, year)).toMatchObject({ type: 'integer', minimum: 1900, maximum: 2500 });
      }
    });

    it.each(forms)('%s: end year not before start year', (_schema, uischema) => {
      const rule = ruleOf(uischema, '#/properties/endYear');
      expect(rule.message).toBe('t(study.end-year-before-start-year)');
      expect(passes(rule, {})).toBe(true);
      expect(passes(rule, { startYear: 2000 })).toBe(true);
      expect(passes(rule, { endYear: 1999 })).toBe(true);
      expect(passes(rule, { startYear: 2000, endYear: 2000 })).toBe(true);
      expect(passes(rule, { startYear: 2000, endYear: 2010 })).toBe(true);
      expect(passes(rule, { startYear: 2000, endYear: 1999 })).toBe(false);
    });
  });

  it.each(['study-form/collection-schema.json', 'population-form/schema.json'])(
    '%s: whole numbers of participants and samples, not negative',
    (schema) => {
      for (const kind of ['participant', 'sample']) {
        expect(propertyOf(schema, `numberOfParticipants.${kind}.number`)).toMatchObject({ type: 'integer', minimum: 0 });
      }
    },
  );

  it('harmonization protocol: participants not negative', () => {
    expect(propertyOf('dataset-form/harmonization-schema.json', 'participants')).toMatchObject({
      type: 'integer',
      minimum: 0,
    });
  });

  it('population: ages not negative, decimals allowed', () => {
    for (const age of ['ageMin', 'ageMax']) {
      expect(propertyOf('population-form/schema.json', `selectionCriteria.${age}`)).toMatchObject({
        type: 'number',
        minimum: 0,
      });
    }
  });

  it('population: maximum age not below minimum age', () => {
    const rule = ruleOf('population-form/uischema.json', '#/properties/selectionCriteria/properties/ageMax');
    expect(rule.message).toBe('t(population.age-max-below-age-min)');
    expect(passes(rule, {})).toBe(true);
    expect(passes(rule, { selectionCriteria: {} })).toBe(true);
    expect(passes(rule, { selectionCriteria: { ageMax: 30 } })).toBe(true);
    // 0 is a value, not an empty field
    expect(passes(rule, { selectionCriteria: { ageMin: 0, ageMax: 0 } })).toBe(true);
    expect(passes(rule, { selectionCriteria: { ageMin: 0.5, ageMax: 2 } })).toBe(true);
    expect(passes(rule, { selectionCriteria: { ageMin: 40, ageMax: 30 } })).toBe(false);
    expect(passes(rule, { selectionCriteria: { ageMin: 1, ageMax: 0 } })).toBe(false);
  });

  describe('data collection event: end not before start', () => {
    // in the schema, so that they apply whatever the dialect of the form definition
    const path = 'data-collection-event-form/schema-mandatory.json';
    const ruleOf = (_path: string, scope: string) => {
      const rules = ((propertyOf(path, scope.split('/').pop() as string).rules as Json).validation ?? []) as Rule[];
      expect(rules).toHaveLength(1);
      return rules[0] as Rule;
    };
    const start = { _startYear: 2010, _startMonth: 6, _startDay: '2010-06-15' };

    it('end year', () => {
      const rule = ruleOf(path, '#/properties/_endYear');
      expect(rule.message).toBe('t(global.messages.error.end-year-before-start-year)');
      expect(passes(rule, { _startYear: 2010 })).toBe(true);
      expect(passes(rule, { _startYear: 2010, _endYear: 2010 })).toBe(true);
      expect(passes(rule, { _startYear: 2010, _endYear: 2009 })).toBe(false);
    });

    it('end month, in the same year only', () => {
      const rule = ruleOf(path, '#/properties/_endMonth');
      expect(rule.message).toBe('t(global.messages.error.end-date-before-start-date)');
      expect(passes(rule, { ...start, _endYear: 2010 })).toBe(true);
      expect(passes(rule, { ...start, _endYear: 2010, _endMonth: 6 })).toBe(true);
      expect(passes(rule, { ...start, _endYear: 2011, _endMonth: 1 })).toBe(true);
      expect(passes(rule, { ...start, _endYear: 2010, _endMonth: 5 })).toBe(false);
      // an earlier end year is reported on the year only
      expect(passes(rule, { ...start, _endYear: 2009, _endMonth: 12 })).toBe(true);
    });

    it('end day, in the same month only', () => {
      const rule = ruleOf(path, '#/properties/_endDay');
      expect(rule.message).toBe('t(global.messages.error.end-date-before-start-date)');
      const end = { _endYear: 2010, _endMonth: 6 };
      expect(passes(rule, { ...start, ...end })).toBe(true);
      expect(passes(rule, { ...start, ...end, _endDay: '2010-06-15' })).toBe(true);
      expect(passes(rule, { ...start, ...end, _endDay: '2010-06-30' })).toBe(true);
      expect(passes(rule, { ...start, ...end, _endDay: '2010-06-10' })).toBe(false);
      // an earlier end month is reported on the month only
      expect(passes(rule, { ...start, _endYear: 2010, _endMonth: 5, _endDay: '2010-05-31' })).toBe(true);
    });

    it.each(['en', 'fr'])('messages in the %s translations', (locale) => {
      const errors = ((read(I18N, `${locale}.json`).global as Json).messages as Json).error as Json;
      expect(errors['end-year-before-start-year']).toBeTruthy();
      expect(errors['end-date-before-start-date']).toBeTruthy();
    });
  });
});
