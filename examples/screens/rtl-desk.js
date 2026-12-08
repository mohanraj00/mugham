// A desk in Hebrew, from right to left. The page gives the locale, the translations and the format of each column. The rows
// have raw values. A kit text with no translation shows in English.
import { define } from '../../src/components/index.js';
import { bindSource, createKit, fill, setLocale } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
setLocale('he-IL', {
  timeZone: 'Asia/Jerusalem',
  texts: {
    'author.full': 'מאת: {name} ({type}, {id})',
    'author.line': 'מאת: {type} {id}',
    'author.agent': 'סוכן',
    'chart.help': 'מקשי החצים עוברים בין הנקודות. כל ערך מתחיל במספר הסדרה.',
    'chart.hide': 'הסתרת טבלת הנתונים',
    'chart.show': 'הצגת טבלת הנתונים',
    'table.all': 'הכול',
    'table.ascending': '{column}, סדר עולה',
    'table.descending': '{column}, סדר יורד',
    'table.details': 'פרטים',
    'table.details_name': 'פרטים על {key}',
    'table.group': { one: '{value} (שורה {count})', two: '{value} ({count} שורות)', other: '{value} ({count} שורות)' },
    'table.group_by': 'קיבוץ לפי',
    'nav.next_name': 'העמוד הבא',
    'table.no_group': 'ללא קיבוץ',
    'nav.previous_name': 'העמוד הקודם',
    'table.no_sort': 'ללא מיון',
    'table.row_details': 'פרטי השורה',
    'table.rows': 'שורות {first} עד {last} מתוך {total}. עמוד {page} מתוך {pages}.',
    'table.sort': 'מיון:',
  },
});
define();
themeLinks(document.querySelector('.screen-themes'));
document.querySelector('mu-app-shell').fill = fill('app-shell', {
  nav_label: 'מדורי חדר הקריאה', menu_label: 'תפריט', close_label: 'סגירת התפריט', skip_label: 'דילוג אל ההשאלות',
});

const { mount } = createKit({ actor: { type: 'agent', id: 'loan-reader' } });
const [loans, fees] = ['loans', 'fees'].map((id) => document.getElementById(id));
const values = ['פעיל', 'באיחור'];
const rows = [
  { id: 'L-5', title: 'מפות נהרות', status: values[0], due: '2026-12-08', fee: 0, share: 0.25 },
  { id: 'L-6', title: 'כלי חרס', status: values[1], due: '2026-12-02', fee: 1250.5, share: 0.925 },
  { id: 'L-7', title: 'ציפורי לילה', status: values[0], due: '2026-12-10', fee: 12, share: 0.4 },
  { id: 'L-8', title: 'מדריך זרעים', status: values[1], due: '2026-12-04', fee: 640.25, share: 1 },
];
const fee = { name: 'fee', type: 'number', format: 'currency', currency: 'EUR' };
bindSource(loans, 'loans', {
  key: 'id',
  columns: [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'status', type: 'enum', values }, { name: 'due', type: 'date' },
    fee, { name: 'share', type: 'number', format: 'percent' }],
  rows,
});
bindSource(fees, 'fees', { columns: [{ name: 'title', type: 'text' }, fee], rows: rows.map(({ title, fee: amount }) => ({ title, fee: amount })) });
mount('table', { label: 'השאלות לפי מצב', columns: ['כותר', 'מצב', 'להחזרה עד', 'עמלה', 'נקרא'],
  source: { source: 'loans', columns: ['title', 'status', 'due', 'fee', 'share'], view: { group: { column: 'status', collapsed: [values[0]] } } },
}, { parent: loans });
mount('chart', { title: 'עמלות לפי כותר', type: 'bar', units: 'EUR', x_label: 'כותר', y_label: 'עמלה', labels: ['עמלה'],
  source: { source: 'fees', columns: ['title', 'fee'] } }, { parent: fees });
