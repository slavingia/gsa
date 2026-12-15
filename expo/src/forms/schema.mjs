export const FORMAT = 'login-form/1';

export const ATTRIBUTES = {
  name: { title: 'Legal name', type: 'string' },
  birth_date: { title: 'Date of birth', type: 'string' },
  'address.home': { title: 'Home address', type: 'string' },
  'ssn.record': { title: 'Social Security record', type: 'string' },
  'identity.document': { title: 'Identity document', type: 'string' },
  'license.number': { title: 'Driver’s license number', type: 'string' },
  'veteran.status': { title: 'Veteran status', type: 'string' },
};

export const CONTROLS = {
  radio: ['string'],
  checkboxes: ['array'],
  yesno: ['boolean'],
  stepper: ['integer'],
  date: ['string'],
  text: ['string'],
  proved: ['string'],
};

export const RESPONSES = {
  voluntary: 'Answering is voluntary.',
  benefit: 'You need to answer to get what this form is for.',
  mandatory: 'The law requires an answer.',
};

const SECRET = /\b(ssn|social security (number|no)|password|passcode|pin|sign-?in code|one-?time code|security code|card number|cvv|routing|account number|bank account|maiden name)\b/i;
const KEYWORDS = new Set(['type', 'enum', 'const', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'format', 'items', 'minItems', 'maxItems', 'uniqueItems', 'title', 'description']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function realDate(s) {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function shiftDate(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function matches(schema, value) {
  if (!isObject(schema)) return false;
  const { type } = schema;
  if (type === 'string' && typeof value !== 'string') return false;
  if (type === 'boolean' && typeof value !== 'boolean') return false;
  if (type === 'integer' && !Number.isInteger(value)) return false;
  if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) return false;
  if (type === 'array' && !Array.isArray(value)) return false;
  if ('const' in schema && !same(schema.const, value)) return false;
  if (schema.enum && !schema.enum.some((option) => same(option, value))) return false;
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) return false;
    if (typeof schema.maximum === 'number' && value > schema.maximum) return false;
  }
  if (typeof value === 'string') {
    const length = [...value].length;
    if (typeof schema.minLength === 'number' && length < schema.minLength) return false;
    if (typeof schema.maxLength === 'number' && length > schema.maxLength) return false;
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) return false;
    if (schema.format === 'date' && !realDate(value)) return false;
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) return false;
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) return false;
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) return false;
    if (schema.items && !value.every((item) => matches(schema.items, item))) return false;
  }
  return true;
}

export function keyOf(scope) {
  const found = typeof scope === 'string' ? /^#\/properties\/([A-Za-z][A-Za-z0-9_]*)$/.exec(scope) : null;
  return found ? found[1] : null;
}

export function say(text, language = 'en') {
  if (typeof text === 'string') return text;
  return text?.[language] ?? text?.en ?? '';
}

export function shown(rule, answers) {
  if (!rule) return true;
  const value = answers[keyOf(rule.condition.scope)];
  const met = value !== undefined && matches(rule.condition.schema, value);
  return rule.effect === 'HIDE' ? !met : met;
}

export function visiblePages(form, answers) {
  return form.pages
    .map((page, index) => ({ page, index, elements: shown(page.rule, answers) ? page.elements.filter((e) => shown(e.rule, answers)) : [] }))
    .filter((p) => p.elements.length > 0);
}

export function visibleKeys(form, answers) {
  return visiblePages(form, answers).flatMap((p) => p.elements.map((e) => keyOf(e.scope)));
}

export function problems(form, answers, origins = {}) {
  const found = {};
  const required = new Set(form.data.required ?? []);
  for (const { elements } of visiblePages(form, answers)) {
    for (const element of elements) {
      const key = keyOf(element.scope);
      const value = answers[key];
      const empty = value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
      if (empty) {
        if (required.has(key)) found[key] = 'missing';
        continue;
      }
      if (!matches(form.data.properties[key], value)) found[key] = 'invalid';
      else if (element.control === 'proved' && origins[key] !== `proved:${element.fill.attribute}`) found[key] = 'unproved';
    }
  }
  const visible = new Set(visibleKeys(form, answers));
  for (const key of Object.keys(answers)) if (!visible.has(key)) found[key] = 'unasked';
  return found;
}

export function trimmed(form, answers) {
  const visible = new Set(visibleKeys(form, answers));
  return Object.fromEntries(Object.entries(answers).filter(([key, value]) => visible.has(key) && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)));
}

function texts(form, problemsFound, text, where, need = true) {
  if (text === undefined && !need) return;
  if (typeof text === 'string') {
    if (!text.trim()) problemsFound.push(`${where} is empty`);
    if (form.languages.length > 1) problemsFound.push(`${where} is in one language, and the form lists ${form.languages.join(', ')}`);
    return;
  }
  if (!isObject(text)) return void problemsFound.push(`${where} is missing`);
  for (const language of form.languages) if (typeof text[language] !== 'string' || !text[language].trim()) problemsFound.push(`${where} has no ${language} text`);
}

function ruleProblems(form, rule, where, out) {
  if (rule === undefined) return;
  if (!isObject(rule) || (rule.effect !== 'SHOW' && rule.effect !== 'HIDE')) return void out.push(`${where} has a rule whose effect is not SHOW or HIDE`);
  const key = keyOf(rule.condition?.scope);
  if (!key || !form.data.properties[key]) return void out.push(`${where} has a rule about a question that is not in the form`);
  if (!isObject(rule.condition.schema)) out.push(`${where} has a rule with no condition`);
}

export function check(form, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const out = [];
  if (!isObject(form)) return ['The form is not an object'];
  if (form.format !== FORMAT) out.push(`format must be ${FORMAT}`);
  if (typeof form.id !== 'string' || !/^[a-z0-9-]+\.[a-z0-9-]+$/.test(form.id)) out.push('id must read agency.form-name in lower case');
  if (!realDate(form.version)) out.push('version must be the date this version took effect');
  if (!Array.isArray(form.languages) || form.languages[0] !== 'en' || !form.languages.every((l) => /^[a-z]{2}$/.test(l))) return [...out, 'languages must be a list that starts with en'];
  const agency = form.agency;
  if (!isObject(agency) || typeof agency.id !== 'string' || typeof agency.name !== 'string' || typeof agency.domain !== 'string' || !/^[a-z0-9.-]+\.(gov|mil)$/.test(agency.domain)) out.push('agency needs an id, a name and a .gov or .mil domain');
  else if (form.id.split('.')[0] !== agency.id) out.push('id must begin with the agency’s id');
  texts(form, out, form.title, 'title');
  texts(form, out, form.summary, 'summary');

  const notice = form.notice;
  if (!isObject(notice)) out.push('notice is missing');
  else {
    if (typeof notice.omb !== 'string' || !/^\d{4}-\d{4}$/.test(notice.omb)) out.push('notice.omb must be an OMB control number, four digits, a hyphen, four digits');
    if (!realDate(notice.expires)) out.push('notice.expires must be a date');
    else if (notice.expires < today) out.push('notice.expires has passed, so the control number is not currently valid');
    if (!Number.isInteger(notice.minutes) || notice.minutes < 1) out.push('notice.minutes must be the estimated minutes to answer');
    if (!Object.hasOwn(RESPONSES, notice.response)) out.push('notice.response must be voluntary, benefit or mandatory');
    if (notice.response !== 'voluntary') texts(form, out, notice.authority, 'notice.authority');
    texts(form, out, notice.purpose, 'notice.purpose');
    texts(form, out, notice.use, 'notice.use');
    texts(form, out, notice.comments, 'notice.comments');
    texts(form, out, notice.privacy, 'notice.privacy', false);
  }

  if (!Array.isArray(form.otherWays) || form.otherWays.length === 0) out.push('otherWays must name at least one way to do this without the app');
  else form.otherWays.forEach((way, i) => texts(form, out, way, `otherWays ${i + 1}`));

  const data = form.data;
  if (!isObject(data) || data.type !== 'object' || !isObject(data.properties)) return [...out, 'data must be a JSON Schema object with properties'];
  const keys = Object.keys(data.properties);
  for (const key of data.required ?? []) if (!keys.includes(key)) out.push(`data.required names ${key}, which is not a property`);
  for (const key of keys) {
    const property = data.properties[key];
    if (!keyOf(`#/properties/${key}`)) out.push(`${key} is not a usable property name`);
    if (!isObject(property) || typeof property.type !== 'string') {
      out.push(`${key} has no type`);
      continue;
    }
    for (const word of Object.keys(property)) if (!KEYWORDS.has(word)) out.push(`${key} uses ${word}, which this format does not read`);
    if (property.pattern) {
      try {
        new RegExp(property.pattern, 'u');
      } catch {
        out.push(`${key} has a pattern that is not a regular expression`);
      }
    }
  }

  if (!Array.isArray(form.pages) || form.pages.length === 0) return [...out, 'pages is empty'];
  if (form.pages.length > 12) out.push('a form has at most 12 pages');
  const placed = new Map();
  form.pages.forEach((page, p) => {
    const at = `page ${p + 1}`;
    texts(form, out, page.title, `${at} title`);
    texts(form, out, page.help, `${at} help`);
    ruleProblems(form, page.rule, at, out);
    if (!Array.isArray(page.elements) || page.elements.length === 0) return void out.push(`${at} asks nothing`);
    if (page.elements.length > 4) out.push(`${at} asks more than four things`);
    for (const element of page.elements) {
      const key = keyOf(element?.scope);
      const property = key ? data.properties[key] : undefined;
      if (!property) {
        out.push(`${at} points at ${element?.scope}, which is not a property`);
        continue;
      }
      if (placed.has(key)) out.push(`${key} is asked twice`);
      placed.set(key, p);
      texts(form, out, element.label, `${key} label`);
      texts(form, out, element.hint, `${key} hint`, false);
      ruleProblems(form, element.rule, key, out);
      const types = CONTROLS[element.control];
      if (!types) {
        out.push(`${key} uses the control ${element.control}, which does not exist`);
        continue;
      }
      if (!types.includes(property.type)) out.push(`${key} is ${property.type}, which the ${element.control} control cannot hold`);
      const words = `${key} ${say(element.label)} ${say(element.hint)}`;
      if (element.control === 'text') {
        if (SECRET.test(words.replace(/_/g, ' '))) out.push(`${key} asks a person to type a secret. Ask for a proved attribute, or leave it out`);
        if (!Number.isInteger(property.maxLength) || property.maxLength > 500) out.push(`${key} needs a maxLength of 500 or less`);
      }
      if (element.control === 'radio' || element.control === 'checkboxes') {
        const allowed = element.control === 'radio' ? property.enum : property.items?.enum;
        if (!Array.isArray(allowed) || allowed.length < 2) out.push(`${key} needs an enum of at least two choices`);
        else if (!isObject(element.options) || !same(Object.keys(element.options).sort(), [...allowed].sort())) out.push(`${key} needs one option label for each choice in its enum`);
        else for (const option of allowed) texts(form, out, element.options[option], `${key} option ${option}`);
      }
      if (element.control === 'stepper' && (!Number.isInteger(property.minimum) || !Number.isInteger(property.maximum) || property.maximum < property.minimum)) out.push(`${key} needs a whole minimum and maximum`);
      if (element.control === 'date') {
        if (property.format !== 'date') out.push(`${key} needs format date`);
        if (!Number.isInteger(element.earliest) || !Number.isInteger(element.latest) || element.latest < element.earliest) out.push(`${key} needs earliest and latest, in days from today`);
      }
      if (element.control === 'proved') {
        if (!isObject(element.fill) || !Object.hasOwn(ATTRIBUTES, element.fill.attribute)) out.push(`${key} asks for an attribute Login.gov does not prove`);
        texts(form, out, element.why, `${key} why`);
      } else if (element.fill) out.push(`${key} has fill, which only a proved control reads`);
    }
  });
  for (const key of keys) if (!placed.has(key)) out.push(`${key} is in data and on no page`);
  form.pages.forEach((page, p) => {
    const rules = [page.rule, ...(page.elements ?? []).map((e) => e?.rule)].filter(isObject);
    for (const rule of rules) {
      const key = keyOf(rule.condition?.scope);
      if (key && placed.has(key) && placed.get(key) > p) out.push(`page ${p + 1} depends on ${key}, which is asked later`);
    }
  });

  if (!isObject(form.sign)) out.push('sign is missing');
  else texts(form, out, form.sign.statement, 'sign.statement');

  const submit = form.submit;
  if (!isObject(submit) || typeof submit.url !== 'string') out.push('submit.url is missing');
  else {
    let url = null;
    try {
      url = new URL(submit.url);
    } catch {}
    const domain = agency?.domain;
    if (!url || url.protocol !== 'https:' || url.username || url.password || typeof domain !== 'string' || !(url.hostname === domain || url.hostname.endsWith(`.${domain}`))) out.push('submit.url must be an https address on the agency’s own domain');
  }
  return out;
}
