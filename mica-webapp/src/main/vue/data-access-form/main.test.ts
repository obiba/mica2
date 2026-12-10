import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nextTick } from 'vue';
import type { MountOptions } from './types';

// page globals of scripts.ftl / data-access-scripts.ftl
const MicaService = {
  normalizeUrl: vi.fn((url: string) => `/mica${url}`),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
  redirect: vi.fn(),
};
const DataAccessService = { submit: vi.fn(), approve: vi.fn() };
const axios = { put: vi.fn() };
vi.stubGlobal('MicaService', MicaService);
vi.stubGlobal('DataAccessService', DataAccessService);
vi.stubGlobal('axios', axios);
vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({}) })));
// jsdom has no screen.orientation, which the Quasar Screen plugin reads (quasar >= 2.34)
Object.defineProperty(window.screen, 'orientation', {
  value: { type: 'landscape-primary', angle: 0, addEventListener: vi.fn(), removeEventListener: vi.fn() },
});

const messages = { validationSuccess: 'valid', validationError: 'invalid', validationErrorOnSubmit: 'cannot submit', errorOnSave: 'save failed', conflictOnSave: 'reload?' };

// the schema of the form, as the server injects it: a required name, a conditional required field
const schema = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    other: { type: 'boolean', title: 'Other?' },
    otherText: { type: 'string', title: 'Which?' },
  },
  required: ['name'],
};
// the angular-schema-form definition of a form revision from before the JSON Forms dialect
const definition = ['name', 'other', { key: 'otherText', required: true, condition: 'model.other' }];
// the same form as a JSON Forms UI schema
const uischema = {
  type: 'VerticalLayout',
  elements: [
    { type: 'Label', text: '<h3>Applicant</h3>' },
    { type: 'Control', scope: '#/properties/name' },
    { type: 'Control', scope: '#/properties/other' },
    { type: 'Control', scope: '#/properties/otherText', rules: { visible: 'other' } },
  ],
};

const api = () => window.MicaDataAccessForm;
const flush = async () => { for (let i = 0; i < 5; i++) await nextTick(); };

function mountForm(model: Record<string, any>, readOnly = false, definitionOrUischema: unknown = definition, contentHash?: string) {
  document.body.innerHTML = '<div id="data-access-form"></div>';
  const options: MountOptions = { schema, definition: definitionOrUischema, model, readOnly, lang: 'en', contextPath: '/mica', messages, contentHash };
  api().mount('#data-access-form', options);
}

describe('MicaDataAccessForm', () => {
  beforeEach(async () => {
    await import('./main');
    vi.clearAllMocks();
  });
  afterEach(() => { document.body.innerHTML = ''; });

  it('mounts the converted form in the page element', async () => {
    mountForm({ name: 'Jane' });
    await flush();
    const root = document.querySelector('#data-access-form')!;
    expect(root.classList.contains('mica-json-form')).toBe(true);
    expect(root.querySelectorAll('.q-field').length).toBe(1); // otherText hidden by its condition
    expect((root.querySelector('input') as HTMLInputElement).value).toBe('Jane');
    expect(root.querySelector('.q-toggle')).not.toBeNull();
  });

  it('mounts a JSON Forms UI schema as it is', async () => {
    mountForm({ name: 'Jane' }, false, uischema);
    await flush();
    const root = document.querySelector('#data-access-form')!;
    expect(root.querySelector('h3')?.textContent).toBe('Applicant');
    expect(root.querySelectorAll('.q-field').length).toBe(1); // otherText hidden by its rule
    expect((root.querySelector('input') as HTMLInputElement).value).toBe('Jane');
    expect(api().validate()).toBe(true);
    mountForm({ name: 'Jane', other: true }, false, uischema);
    await flush();
    expect(document.querySelectorAll('#data-access-form .q-field').length).toBe(2);
    expect(api().validate()).toBe(true); // otherText is not required by the schema
  });

  it('logs an error when the mount element is missing', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML = '';
    api().mount('#nope', { schema, definition, model: {}, readOnly: false, lang: 'en', contextPath: '', messages });
    expect(error).toHaveBeenCalledWith(expect.stringContaining("'#nope' not found"));
    error.mockRestore();
  });

  it('validates with a toast, showing the errors only from then on', async () => {
    mountForm({});
    await flush();
    expect(document.querySelectorAll('.q-field--error').length).toBe(0);
    expect(api().validate()).toBe(false);
    await flush();
    expect(MicaService.toastWarning).toHaveBeenCalledWith('invalid');
    expect(document.querySelectorAll('.q-field--error').length).toBe(1);
    expect(api().errors().map((e) => e.keyword)).toEqual(['required']);
  });

  it('ignores the required fields hidden by a condition', async () => {
    mountForm({ name: 'Jane', other: false });
    await flush();
    expect(api().validate()).toBe(true);
    expect(MicaService.toastSuccess).toHaveBeenCalledWith('valid');
    mountForm({ name: 'Jane', other: true });
    await flush();
    expect(api().validate()).toBe(false);
    expect(api().errors().map((e) => e.params.missingProperty)).toEqual(['otherText']);
  });

  it('saves the model and redirects to the form page, toasts on failure', async () => {
    mountForm({ name: 'Jane' });
    await flush();
    axios.put.mockResolvedValueOnce({});
    api().save('DAR-1');
    await flush();
    expect(axios.put).toHaveBeenCalledWith('/mica/ws/data-access-request/DAR-1/model', { name: 'Jane' }, { headers: { 'Content-Type': 'application/json' } });
    expect(MicaService.redirect).toHaveBeenCalledWith('/mica/data-access-form/DAR-1');

    axios.put.mockResolvedValueOnce({});
    api().save('DAR-1', 'amendment', 'DAR-1-A1');
    await flush();
    expect(axios.put).toHaveBeenLastCalledWith('/mica/ws/data-access-request/DAR-1/amendment/DAR-1-A1/model', expect.anything(), expect.anything());
    expect(MicaService.redirect).toHaveBeenLastCalledWith('/mica/data-access-amendment-form/DAR-1-A1');

    vi.spyOn(console, 'dir').mockImplementation(() => {});
    axios.put.mockRejectedValueOnce(new Error('boom'));
    api().save('DAR-1');
    await flush();
    expect(MicaService.toastError).toHaveBeenCalledWith('save failed');
  });

  it('sends the content hash read, asks to reload on a conflict, keeps the typed values on cancel and then overwrites', async () => {
    mountForm({ name: 'Jane' }, false, definition, 'abc');
    await flush();
    const confirm = vi.spyOn(window, 'confirm');
    const toasts = MicaService.toastError.mock.calls.length;
    const redirects = MicaService.redirect.mock.calls.length;

    confirm.mockReturnValueOnce(false);
    axios.put.mockRejectedValueOnce({ response: { status: 409 } });
    api().save('DAR-1');
    await flush();
    expect(axios.put).toHaveBeenLastCalledWith('/mica/ws/data-access-request/DAR-1/model', { name: 'Jane' },
      { headers: { 'Content-Type': 'application/json' }, params: { contentHash: 'abc' } });
    expect(confirm).toHaveBeenCalledWith('reload?');
    expect(api().errors()).toEqual([]);
    expect(MicaService.toastError.mock.calls.length).toBe(toasts);
    expect(MicaService.redirect.mock.calls.length).toBe(redirects);

    axios.put.mockResolvedValueOnce({});
    api().save('DAR-1');
    await flush();
    expect(axios.put).toHaveBeenLastCalledWith('/mica/ws/data-access-request/DAR-1/model', { name: 'Jane' },
      { headers: { 'Content-Type': 'application/json' }, params: undefined });
  });

  it('trims the text of the fields constrained by a pattern', async () => {
    const { trimPatterned } = await import('./main');
    const emailSchema = {
      type: 'object',
      properties: {
        email: { type: 'string', pattern: '^\\s*\\S+@\\S+\\s*$' },
        name: { type: 'string' },
        staff: { type: 'array', items: { type: 'object', properties: { email: { type: 'string', pattern: '^\\S+@\\S+$' } } } },
      },
    };
    expect(trimPatterned(emailSchema, { email: ' a@b.org ', name: ' Jane ', staff: [{ email: 'c@d.org\t' }], other: 1 }))
      .toEqual({ email: 'a@b.org', name: ' Jane ', staff: [{ email: 'c@d.org' }], other: 1 });
  });

  it('trims the patterned fields of conditional and referenced schemas', async () => {
    const { trimPatterned } = await import('./main');
    const email = { type: 'string', pattern: '^\\s*\\S+@\\S+\\s*$' };
    const schema = {
      definitions: { contact: { type: 'object', properties: { email } } },
      type: 'object',
      properties: { pi: { $ref: '#/definitions/contact' }, name: { type: 'string' } },
      if: { properties: { hasRep: { const: true } } },
      then: { properties: { repEmail: email } },
      allOf: [{ properties: { other: { anyOf: [email] } } }],
      dependencies: { name: { properties: { backup: email } } },
    };
    expect(trimPatterned(schema, { pi: { email: ' a@b.org ' }, name: ' Jane ', hasRep: true, repEmail: ' r@x.org ', other: ' o@x.org', backup: 'b@x.org ' }))
      .toEqual({ pi: { email: 'a@b.org' }, name: ' Jane ', hasRep: true, repEmail: 'r@x.org', other: 'o@x.org', backup: 'b@x.org' });
  });

  it('submits and approves only a valid form', async () => {
    mountForm({});
    await flush();
    api().submit('DAR-1');
    api().approveAgreement('DAR-1', 'DAR-1-administrator');
    expect(DataAccessService.submit).not.toHaveBeenCalled();
    expect(DataAccessService.approve).not.toHaveBeenCalled();
    expect(MicaService.toastError).toHaveBeenCalledTimes(2);
    expect(MicaService.toastError).toHaveBeenCalledWith('cannot submit');

    mountForm({ name: 'Jane' });
    await flush();
    api().submit('DAR-1', 'feasibility', 'DAR-1-F1');
    api().approveAgreement('DAR-1', 'DAR-1-administrator');
    expect(DataAccessService.submit).toHaveBeenCalledWith('DAR-1', 'feasibility', 'DAR-1-F1');
    expect(DataAccessService.approve).toHaveBeenCalledWith('DAR-1', 'agreement', 'DAR-1-administrator');
  });

  it('renders read-only', async () => {
    mountForm({ name: 'Jane' }, true);
    await flush();
    expect(document.querySelectorAll('.q-field--readonly').length).toBe(1);
  });
});
