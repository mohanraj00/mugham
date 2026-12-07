// The check of a citation and of its locator. The card provenance and a bound value of the page use the same
// functions, so the two always accept the same citations.
import FILL_SCHEMA from '../../catalog/schema/fill.schema.json' with { type: 'json' };
import { schemaErrors } from './validate.js';

const CITATION = FILL_SCHEMA.properties.slots.properties.citation;

// The validator accepts only an https: locator with no user name. Check it again before the kit shows or opens it.
// Give the parsed URL, or null if the locator does not parse or is not safe.
export function safeLocator(locator) {
  let url;
  try {
    url = new URL(locator);
  } catch {
    return null;
  }
  return url.protocol === 'https:' && !url.username && !url.password ? url : null;
}

// The locator opens only after a person clicks the button. The element first sends a cancelable mu-open event, so
// that the application can open the locator.
export function openLocator(source, locator) {
  const url = safeLocator(locator);
  if (!url) return;
  const event = new CustomEvent('mu-open', { bubbles: true, composed: true, cancelable: true, detail: { locator: url.href } });
  if (source.dispatchEvent(event)) window.open(url.href, '_blank', 'noopener,noreferrer');
}

// The errors of a citation { source, locator }: the citation slot of the fill schema, and then the locator check of
// the provenance. path starts each error.
export function citationErrors(citation, path) {
  const errors = schemaErrors(citation, CITATION, FILL_SCHEMA, path, path);
  if (errors.length) return errors;
  return safeLocator(citation.locator) ? [] : [`${path}.locator: must be an https: address with no user name`];
}
