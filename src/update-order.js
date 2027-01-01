// The order rule of each update of the page (catalog/README.md, "Updates of a mounted form"). It uses no DOM interface.
import { beginUIObservation } from './observation.js';

// The sequence of the last accepted update of one element.
export class UpdateOrder {
  #last = 0;

  reset() {
    this.#last = 0;
  }

  // Runs one update. read() gives { errors, entries } and changes nothing. apply(entries) returns true if a value waits
  // for a receipt. Returns the errors of the call.
  run(element, sequence, read, apply) {
    const observation = beginUIObservation(element, 'update');
    let code = 'failed';
    try {
      if (!Number.isSafeInteger(sequence) || sequence < 1) {
        code = 'refused';
        return ['the sequence must be a safe integer of 1 or more'];
      }
      if (sequence <= this.#last) {
        code = 'stale';
        return [];
      }
      const { errors, entries } = read();
      if (errors.length) {
        code = 'refused';
        return errors;
      }
      this.#last = sequence;
      code = apply(entries) ? 'deferred' : 'applied';
      return [];
    } finally {
      observation?.(code);
    }
  }
}
