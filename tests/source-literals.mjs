// Text values for the source view and rendering checks.
export const EXPRESSIONS = ['=SUM(A1:A9)', '+1+1', '@cmd', 'Math.max', 'row => row.due', '${title}', '{{ title }}',
  'fetch(url)', 'eval', 'a && b', 'due >= today', 'function () {}', 'new Date (0)', 'javascript:go', '<script>'];
export const MARKUP = '<mark data-view-literal="sample">{{ title }}</mark>';

export const viewFields = (text) => [
  { source: text, columns: ['title'] },
  { source: 'loans', columns: ['title', text] },
  { source: 'loans', columns: ['title'], view: { filter: { column: 'title', equals: text } } },
  { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: text } } },
  { source: 'loans', columns: ['title'], view: { sort: { column: text, order: 'ascending' } } },
  { source: 'loans', columns: ['title'], view: { [text]: {} } },
];
