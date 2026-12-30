// The fields that send a typed value (catalog/README.md, "Typed values"): a quantity field and a yes or no field.
// Each one keeps "not answered" and "I do not know" apart from each other answer. The field shows each text of
// the fill and of the page as text.
import { COMPACT_CSS, compactChoices, FieldElement } from './fields.js';
import { amountMarks, readAmount } from './amount.js';
import { localeTag, t } from '../locale.js';
import { el, setText, sheet } from '../render/dom.js';
import { compareAmounts, isAmount } from '../offline/typed-value.js';

const UNANSWERED = Object.freeze({ state: 'unanswered' });
const UNKNOWN = Object.freeze({ state: 'unknown' });
const CURRENCY = /^[A-Z]{3}$/;
const decimalsOf = (amount) => amount.split('.')[1]?.length ?? 0;

const TYPED_CSS = sheet(`
  .amount { display: flex; align-items: center; gap: var(--mu-space-2); }
  .amount input { min-inline-size: 0; inline-size: 100%; }
  [part="kind"] { color: var(--mu-color-text-muted); white-space: nowrap; }
  [part="parsed"] { display: block; margin-block-start: var(--mu-space-1); }
  [part="parsed"]:empty { display: none; }
  .unknown { display: flex; align-items: center; gap: var(--mu-space-2); min-block-size: var(--mu-size-touch, 44px); cursor: pointer; }
  .unknown:has(:disabled) { cursor: not-allowed; opacity: 0.6; }
  input:disabled { opacity: 0.6; }
  @media (forced-colors: active) {
    [part="kind"] { color: CanvasText; }
    .unknown:has(:disabled), input:disabled { color: GrayText; opacity: 1; }
  }
`);

// The text of "I do not know". The form gives the text of the page. A field with no form shows the kit text.
const unknownText = (element) => (typeof element.unknownLabel === 'string' && element.unknownLabel ? element.unknownLabel : t('field.unknown'));

// The rules of the answer keys of a fill, for both fields.
function answerRules(data) {
  if (data.answer !== undefined && data.value !== undefined) return ['data.answer: a fill gives the answer or the value, not both'];
  if (data.answer === 'unknown' && data.unknown !== true) return ['data.answer: the field does not permit the answer I do not know'];
  return [];
}

export class MuQuantityField extends FieldElement {
  static component = 'quantity-field';
  static styles = [...FieldElement.styles, TYPED_CSS];
  #input = null;
  #unknown = null;
  #marks = null;
  #parsed = null;

  // The kind, the currency or unit, the decimals and the limits agree, and each amount has its one form.
  static rules(data) {
    if ((data.kind === 'money') !== (data.currency !== undefined)) return ['data.currency: only money has a currency, and money needs one'];
    if (data.currency !== undefined && !CURRENCY.test(data.currency)) return ['data.currency: must be a code of 3 capital letters'];
    if ((data.kind === 'unit') !== (data.unit !== undefined)) return ['data.unit: only unit has a unit, and unit needs one'];
    for (const key of ['value', 'minimum', 'maximum']) {
      const amount = data[key];
      if (amount !== undefined && (!isAmount(amount) || decimalsOf(amount) !== data.decimals)) {
        return [`data.${key}: must be an amount with ${data.decimals} decimals in its one form`];
      }
    }
    const { minimum: low, maximum: high, value } = data;
    if (low !== undefined && high !== undefined && compareAmounts(low, high) > 0) return ['data.minimum: the minimum is more than the maximum'];
    if (value !== undefined && ((low !== undefined && compareAmounts(value, low) < 0) || (high !== undefined && compareAmounts(value, high) > 0))) {
      return ['data.value: the amount is outside the range'];
    }
    return answerRules(data);
  }

  // The typed value of the data of a fill.
  static fillValue(data) {
    if (data.answer === 'unknown') return UNKNOWN;
    if (data.value === undefined) return UNANSWERED;
    return Object.freeze({ kind: data.kind, ...(data.currency ? { currency: data.currency } : {}),
      ...(data.unit ? { unit: data.unit } : {}), amount: data.value });
  }

  // The data of a fill that shows a typed value, or null if the value does not agree with the kind of the field.
  static dataOf(data, value) {
    const rest = { ...data };
    delete rest.value;
    delete rest.answer;
    if (value?.state === 'unanswered') return rest;
    if (value?.state === 'unknown') return { ...rest, answer: 'unknown' };
    const agrees = value?.kind === data.kind && value.currency === data.currency && value.unit === data.unit;
    return agrees && typeof value.amount === 'string' ? { ...rest, value: value.amount } : null;
  }

  // The display text of a typed value, in the number format of the locale. Intl reads the amount as a decimal text,
  // so it rounds no digit. With no locale, the amount keeps its raw form.
  static textOf(value, data, unknown) {
    if (value?.state === 'unknown') return unknown;
    if (value?.state !== undefined || typeof value?.amount !== 'string') return t('field.unanswered');
    const tag = localeTag();
    const known = typeof tag === 'string' && Intl.NumberFormat.supportedLocalesOf(tag).length > 0;
    const decimals = decimalsOf(value.amount);
    const number = known ? new Intl.NumberFormat(tag, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
      .format(value.amount) : value.amount;
    if (value.kind === 'percent') return `${number} %`;
    if (value.kind === 'unit') return `${number} ${value.unit}`;
    // The code shows on the side that the locale uses for a currency.
    const sample = new Intl.NumberFormat(known ? tag : 'en-US', { style: 'currency', currency: value.currency, currencyDisplay: 'code' })
      .formatToParts(1);
    const first = sample.findIndex((item) => item.type === 'currency') < sample.findIndex((item) => item.type === 'integer');
    return first ? `${value.currency} ${number}` : `${number} ${value.currency}`;
  }

  get value() {
    if (!this.fill || !this.#input) return null;
    if (this.#unknown?.checked) return UNKNOWN;
    const read = readAmount(this.#input.value, this.fill.data.decimals, this.#marks);
    if (read.problem) return this.#input.value;
    return read.amount === null ? UNANSWERED : this.constructor.fillValue({ ...this.fill.data, answer: undefined, value: read.amount });
  }

  problemText() {
    if (!this.fill || !this.#input || this.fill.data.disabled || this.#unknown?.checked) return null;
    const data = this.fill.data;
    const read = readAmount(this.#input.value, data.decimals, this.#marks);
    if (read.problem === 'decimals') return data.decimals === 0 ? t('field.amount_whole') : t('field.amount_decimals', { count: data.decimals });
    if (read.problem === 'group') return t('field.amount_group', { mark: this.#marks.decimal });
    if (read.problem === 'digits') return t('field.amount_digits');
    if (read.problem) return t('field.amount', { mark: this.#marks.decimal });
    if (read.amount === null) return data.required ? t('field.need_answer') : null;
    const { minimum: low, maximum: high } = data;
    // A limit shows in the form that a person types.
    const shown = (amount) => (amount === undefined ? undefined : amount.replace('.', this.#marks.decimal));
    if ((low !== undefined && compareAmounts(read.amount, low) < 0) || (high !== undefined && compareAmounts(read.amount, high) > 0)) {
      if (low !== undefined && high !== undefined) return t('field.number_between', { low: shown(low), high: shown(high) });
      return low !== undefined ? t('field.number_min', { low: shown(low) }) : t('field.number_max', { high: shown(high) });
    }
    return null;
  }

  problemTarget() {
    return this.#input;
  }

  // The parsed view (catalog/README.md, "Typed values", rule 11): the amount as the kit reads it, or no text.
  changedValue() {
    this.#showParsed();
    super.changedValue();
  }

  #showParsed() {
    if (!this.#parsed) return;
    const value = this.value;
    const shown = typeof value?.amount === 'string' && this.problemText() === null;
    setText(this.#parsed, shown ? this.constructor.textOf(value, this.fill.data) : '');
  }

  control(data, id) {
    this.#marks = amountMarks(localeTag());
    const kindText = data.kind === 'money' ? data.currency : data.kind === 'percent' ? '%' : data.unit;
    const label = el('label', { id: id + '-label', for: id, part: 'label' }, data.label);
    const kind = el('span', { id: id + '-kind', part: 'kind' }, kindText);
    const input = el('input', { id, type: 'text', part: 'input', autocomplete: 'off', 'aria-labelledby': `${id}-label ${id}-kind` });
    input.inputMode = 'decimal';
    input.value = data.value === undefined ? '' : data.value.replace('.', this.#marks.decimal);
    input.addEventListener('input', () => this.changedValue());
    this.#input = input;
    this.#unknown = null;
    const targets = [input];
    this.#parsed = el('span', { id: id + '-parsed', class: 'hint', part: 'parsed' });
    const parts = [label, el('span', { class: 'amount' }, input, kind), this.#parsed];
    if (data.unknown) {
      const box = el('input', { id: id + '-unknown', type: 'checkbox', part: 'unknown' });
      box.checked = data.answer === 'unknown';
      input.disabled = box.checked;
      box.addEventListener('change', () => {
        input.value = '';
        input.disabled = box.checked || Boolean(this.fill?.data.disabled);
        this.changedValue();
      });
      this.#unknown = box;
      targets.push(box);
      parts.push(el('label', { for: box.id, class: 'unknown' }, box, el('span', {}, unknownText(this))));
    }
    return { node: el('span', { class: 'quantity' }, ...parts), targets, labelled: true, descriptionIds: [this.#parsed.id] };
  }

  // Only the amount input has the description of the field.
  describedBy() {
    return [this.#input];
  }

  rendered() {
    super.rendered?.();
    if (this.#unknown?.checked) this.#input.disabled = true;
    this.#showParsed();
  }
}

export class MuYesNoField extends FieldElement {
  static component = 'yes-no-field';
  static styles = [...FieldElement.styles, COMPACT_CSS];
  static submitOnEnter = false;
  #group = null;

  static rules(data) {
    return answerRules(data);
  }

  static fillValue(data) {
    if (data.answer === 'unknown') return UNKNOWN;
    return typeof data.value === 'boolean' ? data.value : UNANSWERED;
  }

  static dataOf(data, value) {
    const rest = { ...data };
    delete rest.value;
    delete rest.answer;
    if (typeof value === 'boolean') return { ...rest, value };
    if (value?.state === 'unanswered') return rest;
    return value?.state === 'unknown' ? { ...rest, answer: 'unknown' } : null;
  }

  static textOf(value, data, unknown) {
    if (value === true) return t('field.yes');
    if (value === false) return t('field.no');
    return value?.state === 'unknown' ? unknown : t('field.unanswered');
  }

  get value() {
    if (!this.fill || !this.#group) return null;
    const checked = this.#group.querySelector('input:checked')?.value;
    if (checked === 'yes') return true;
    if (checked === 'no') return false;
    return checked === 'unknown' ? UNKNOWN : UNANSWERED;
  }

  problemText() {
    if (!this.fill || !this.#group || this.fill.data.disabled) return null;
    return this.fill.data.required && this.value === UNANSWERED ? t('field.need_answer') : null;
  }

  problemTarget() {
    return this.#group.querySelector('input:checked') ?? this.#group.querySelector('input');
  }

  describedBy() {
    return [this.#group];
  }

  control(data, id) {
    const choices = [['yes', t('field.yes')], ['no', t('field.no')], ...(data.unknown ? [['unknown', unknownText(this)]] : [])];
    const start = data.answer === 'unknown' ? 'unknown' : data.value === true ? 'yes' : data.value === false ? 'no' : null;
    if (this.compact) {
      const { node, group, radios, descriptionId } = compactChoices(this, data, id, choices.map(([value, text]) => ({ value, text })), start);
      this.#group = group;
      return { node, targets: radios, labelled: true, descriptionIds: [descriptionId] };
    }
    const radios = choices.map(([value]) => {
      const radio = el('input', { type: 'radio', id: `${id}-${value}`, name: id });
      radio.value = value;
      radio.checked = value === start;
      radio.addEventListener('change', () => this.changedValue());
      return radio;
    });
    this.#group = el('fieldset', { id, part: 'choices' }, el('legend', { class: 'label', part: 'label' }, data.label),
      ...radios.map((radio, index) => el('div', { class: 'option' }, radio, el('label', { for: radio.id }, choices[index][1]))));
    return { node: this.#group, targets: radios, labelled: true };
  }
}
