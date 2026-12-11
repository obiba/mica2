import { describe, expect, it } from 'vitest';
import { PersonDto_Type, type PersonDto } from 'src/models/Mica';
import {
  checkDuplicates,
  duplicateQuery,
  fieldQuery,
  fromPersonModel,
  groupMemberships,
  institutionOptions,
  institutionQuery,
  isVersionConflict,
  membersByRole,
  membershipChanges,
  moveMember,
  noMembershipsQuery,
  personOrigin,
  searchQuery,
  titledName,
  toPersonModel,
  withMemberships,
} from './persons';

const en = (value: string) => [{ lang: 'en', value }];

function member(id: string, ...roles: string[]): PersonDto {
  const memberships = (parentId: string) =>
    roles.map((role) => ({ role, parentId, parentAcronym: [], parentName: [] }));
  return { id, lastName: id, studyMemberships: memberships('s1'), networkMemberships: memberships('n1') };
}

const person: PersonDto = {
  id: 'p1',
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.org',
  institution: {
    name: en('Univ'),
    department: [],
    address: { street: [], city: en('Montreal'), zip: 'H1', country: { iso: 'CAN', name: [] } },
  },
  studyMemberships: [
    {
      role: 'investigator',
      parentId: 's2',
      parentAcronym: en('S2'),
      parentName: en('Study 2'),
      type: PersonDto_Type.STUDY,
    },
    { role: 'contact', parentId: 's2', parentAcronym: en('S2'), parentName: en('Study 2'), type: PersonDto_Type.STUDY },
    { role: 'contact', parentId: 's1', parentAcronym: en('S1'), parentName: en('Study 1'), type: PersonDto_Type.STUDY },
    {
      role: 'contact',
      parentId: 'h1',
      parentAcronym: en('H1'),
      parentName: en('Initiative'),
      type: PersonDto_Type.INITIATIVE,
    },
  ],
  networkMemberships: [{ role: 'contact', parentId: 'n1', parentAcronym: en('N1'), parentName: en('Network') }],
};

describe('persons', () => {
  it('converts a person to a form model and back', () => {
    const model = toPersonModel(person);
    expect(model).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.org',
      institution: {
        name: { en: 'Univ' },
        department: {},
        address: { street: {}, city: { en: 'Montreal' }, zip: 'H1', country: 'CAN' },
      },
    });
    expect(fromPersonModel(person, model)).toEqual({
      ...person,
      institution: {
        name: en('Univ'),
        department: [],
        address: { street: [], city: en('Montreal'), zip: 'H1', country: { iso: 'CAN', name: [] } },
      },
    });
  });

  it('drops the emptied fields', () => {
    const updated = fromPersonModel(person, { lastName: ' Smith ', email: '', institution: { name: {}, address: {} } });
    expect(updated.lastName).toBe('Smith');
    expect(updated.firstName).toBeUndefined();
    expect(updated.email).toBeUndefined();
    expect(updated.institution).toBeUndefined();
    expect(updated.studyMemberships).toBe(person.studyMemberships);
  });

  it('groups the memberships by entity', () => {
    expect(groupMemberships(person, 'study', 'fr')).toEqual([
      { id: 's1', acronym: 'S1', name: 'Study 1', roles: ['contact'], route: '/individual-study/s1' },
      { id: 's2', acronym: 'S2', name: 'Study 2', roles: ['contact', 'investigator'], route: '/individual-study/s2' },
    ]);
    expect(groupMemberships(person, 'initiative', 'en').map((entity) => entity.route)).toEqual([
      '/harmonization-study/h1',
    ]);
    expect(groupMemberships(person, 'network', 'en').map((entity) => entity.id)).toEqual(['n1']);
  });

  it('replaces the roles of the given entities', () => {
    const parent = { id: 's2', acronym: en('S2'), name: en('Study 2') };
    const updated = withMemberships(person, 'study', [parent], ['investigator']);
    expect(groupMemberships(updated, 'study', 'en').find((entity) => entity.id === 's2')?.roles).toEqual([
      'investigator',
    ]);
    expect(groupMemberships(updated, 'initiative', 'en')).toHaveLength(1);
    const removed = withMemberships(person, 'network', [{ id: 'n1', acronym: [], name: [] }], []);
    expect(removed.networkMemberships).toEqual([]);
    const added = withMemberships(person, 'initiative', [{ id: 'h2', acronym: en('H2'), name: [] }], ['contact']);
    expect(added.studyMemberships.at(-1)).toMatchObject({ parentId: 'h2', type: PersonDto_Type.INITIATIVE });
  });

  it('checks the duplicates', () => {
    expect(duplicateQuery({ ...person, firstName: 'Mary Ann' })).toBe('firstName:Mary\\ Ann AND lastName:Doe');
    expect(duplicateQuery({ lastName: '', studyMemberships: [], networkMemberships: [] })).toBe('');
    const others = {
      total: 2,
      from: 0,
      limit: 10,
      persons: [person, { ...person, id: 'p2', email: 'JANE@example.org ' }],
    };
    expect(checkDuplicates(person, others)).toEqual({ sameEmail: 'jane@example.org', sameName: 'Jane Doe' });
    expect(checkDuplicates(person, { ...others, persons: [person] })).toEqual({
      sameEmail: undefined,
      sameName: undefined,
    });
  });

  it('lists the memberships added and removed', () => {
    const before = member('p1', 'contact');
    const after = { ...member('p1', 'investigator'), networkMemberships: before.networkMemberships };
    expect(membershipChanges(before, after)).toEqual({
      added: [{ parent: 'study', parentId: 's1', role: 'investigator' }],
      removed: [{ parent: 'study', parentId: 's1', role: 'contact' }],
    });
    expect(membershipChanges(before, { ...before, studyMemberships: [...before.studyMemberships].reverse() })).toEqual(
      { added: [], removed: [] },
    );
  });

  it('builds the search query of a free text', () => {
    expect(searchQuery('  ')).toBeUndefined();
    expect(searchQuery('jan do')).toBe('jan* AND do*');
    expect(searchQuery('a:b')).toBe('a\\:b*');
    expect(searchQuery('"jane doe"')).toBe('"jane doe"');
  });

  it('restricts the search query to a field', () => {
    expect(fieldQuery('jan* AND do*', 'all', false, 'en')).toBe('jan* AND do*');
    expect(fieldQuery('jan* AND do*', 'id', false, 'en')).toBe('id:jan* AND id:do*');
    expect(fieldQuery('jan*', 'name', true, 'fr')).toBe('name.fr.analyzed:jan*');
    expect(fieldQuery('"jane doe"', 'acronym', true, 'en')).toBe('acronym.en.analyzed:"jane doe"');
  });

  it('groups the members by role in the sort order', () => {
    const persons = [member('a', 'contact'), member('b', 'contact', 'investigator'), member('c', 'other')];
    const members = membersByRole(
      persons,
      'network',
      'n1',
      ['investigator', 'contact'],
      [{ role: 'contact', personIds: ['b'] }],
    );
    expect(members.map((item) => [item.role, item.persons.map((person) => person.id)])).toEqual([
      ['investigator', ['b']],
      ['contact', ['b', 'a']],
      ['other', ['c']],
    ]);
    expect(moveMember(members, 'contact', 'a', -1)).toEqual([
      { role: 'investigator', personIds: ['b'] },
      { role: 'contact', personIds: ['a', 'b'] },
      { role: 'other', personIds: ['c'] },
    ]);
    expect(membersByRole(persons, 'study', 's1', [], undefined).map((item) => item.role)).toEqual([
      'contact',
      'investigator',
      'other',
    ]);
    expect(membersByRole(persons, 'study', 'n1', [], undefined)).toEqual([]);
    expect(moveMember(members, 'contact', 'a', 1)[1]).toEqual({ role: 'contact', personIds: ['b', 'a'] });
  });
});

describe('personOrigin', () => {
  it('reads the entity page the person page was opened from', () => {
    expect(personOrigin('/network/n1/members')).toEqual({ type: 'network', id: 'n1', path: '/network/n1/members' });
    expect(personOrigin('/individual-study/s%201')).toEqual({
      type: 'individual-study',
      id: 's 1',
      path: '/individual-study/s%201',
    });
    expect(personOrigin('/harmonization-study/h1/members?x=1')?.id).toBe('h1');
  });

  it('ignores what is not a document page route', () => {
    expect(personOrigin(undefined)).toBeUndefined();
    expect(personOrigin(['/network/n1'])).toBeUndefined();
    expect(personOrigin('')).toBeUndefined();
    expect(personOrigin('/persons/p1')).toBeUndefined();
    expect(personOrigin('/networks')).toBeUndefined();
    expect(personOrigin('//evil.org/network/n1')).toBeUndefined();
    expect(personOrigin('https://evil.org/network/n1')).toBeUndefined();
    expect(personOrigin('/network/n1/members/extra')).toBeUndefined();
    expect(personOrigin('/network/n1#x')).toBeUndefined();
    expect(personOrigin('/network/%E0%A4%A')).toBeUndefined();
  });
});

describe('isVersionConflict', () => {
  const failure = (status: number, messageTemplate?: string) => ({
    response: { status, data: { code: status, messageTemplate } },
  });

  it('is the stale version 409 only', () => {
    expect(isVersionConflict(failure(409, 'server.error.person.version-conflict'))).toBe(true);
    expect(isVersionConflict(failure(409, 'server.error.person.email-used'))).toBe(false);
    expect(isVersionConflict(failure(400, 'server.error.person.version-conflict'))).toBe(false);
    expect(isVersionConflict(failure(409))).toBe(false);
    expect(isVersionConflict(new Error('network'))).toBe(false);
    expect(isVersionConflict(undefined)).toBe(false);
  });
});

describe('noMembershipsQuery', () => {
  it('restricts the query to the persons without memberships', () => {
    const none = 'NOT _exists_:studyMemberships AND NOT _exists_:networkMemberships';
    expect(noMembershipsQuery(undefined)).toBe(none);
    expect(noMembershipsQuery('')).toBe(none);
    expect(noMembershipsQuery('doe* john*')).toBe(`(doe* john*) AND ${none}`);
  });
});

describe('institutionQuery', () => {
  it('searches the start of the institution name words in the given language', () => {
    expect(institutionQuery('mc gill', 'fr')).toBe('institution.name.fr.analyzed:mc* AND institution.name.fr.analyzed:gill*');
    expect(institutionQuery('  ', 'en')).toBeUndefined();
  });
});

describe('institutionOptions', () => {
  const person = (lastName: string, name: [string, string][], department: [string, string][] = []): PersonDto => ({
    lastName,
    institution: {
      name: name.map(([lang, value]) => ({ lang, value })),
      department: department.map(([lang, value]) => ({ lang, value })),
    },
    studyMemberships: [],
    networkMemberships: [],
  });

  it('lists each name and department once, the first person found kept, sorted', () => {
    const a = person('A', [['en', 'McGill University']], [['en', 'Epidemiology']]);
    const b = person('B', [['en', 'mcgill  university ']], [['en', 'epidemiology']]);
    const c = person('C', [['en', 'McGill University']]);
    const d = person('D', [['en', 'Laval University']], [['en', 'Medicine']]);
    const options = institutionOptions([a, b, c, d], 'en');
    expect(options.map((o) => o.label)).toEqual([
      'Laval University - Medicine',
      'McGill University',
      'McGill University - Epidemiology',
    ]);
    expect(options[2]?.person).toBe(a);
  });

  it('labels in the given language, else the first one, and leaves out the persons without an institution name', () => {
    const fr = person('A', [['fr', 'Université Laval'], ['en', 'Laval University']]);
    const enOnly = person('B', [['en', 'McGill University']]);
    const none: PersonDto = { lastName: 'C', studyMemberships: [], networkMemberships: [] };
    const noName = person('D', [], [['en', 'Medicine']]);
    expect(institutionOptions([fr, enOnly, none, noName], 'fr').map((o) => o.label)).toEqual([
      'McGill University',
      'Université Laval',
    ]);
  });

  it('keeps apart a name and department that only read the same once joined', () => {
    const a = person('A', [['en', 'A B']], [['en', 'C']]);
    const b = person('B', [['en', 'A']], [['en', 'B C']]);
    expect(institutionOptions([a, b], 'en')).toHaveLength(2);
  });
});

describe('titledName', () => {
  const jane: PersonDto = { firstName: 'Jane', lastName: 'Doe', studyMemberships: [], networkMemberships: [] };

  it('puts the title, when there is one, before the full name', () => {
    expect(titledName({ ...jane, title: 'Dr.' })).toBe('Dr. Jane Doe');
    expect(titledName({ ...jane, title: ' Dr. ' })).toBe('Dr. Jane Doe');
    expect(titledName({ ...jane, title: '' })).toBe('Jane Doe');
    expect(titledName(jane)).toBe('Jane Doe');
    expect(titledName({ lastName: 'Doe', title: 'Pr', studyMemberships: [], networkMemberships: [] })).toBe('Pr Doe');
    expect(titledName(undefined)).toBe('');
  });
});
