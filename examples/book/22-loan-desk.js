import './18-loan-desk.js';
import './21-loan-desk.js';
import { makeLoanQueue } from './22-queue.js';

const queues = makeLoanQueue(document.getElementById('production-root'));
await queues.openFor('desk-reader');
