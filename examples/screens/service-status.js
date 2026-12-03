// A synthetic status page of town services: the services, a chart, the data sources with one error, and a section
// that is still loading.
import { define } from '../../src/components/index.js';
import { createKit, fill } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
define();
themeLinks(document.querySelector('.screen-themes'));

const { mount } = createKit({ actor: { type: 'system', id: 'status-page', name: 'Status page' } });

document.getElementById('status').fill = fill('app-shell', {
  nav_label: 'Status sections', menu_label: 'Menu', close_label: 'Close menu', skip_label: 'Skip to the status',
});

const CHECKED = '2031-05-12T08:00Z';
mount('service-status', { services: [
  { label: 'Permits', state: 'up', group: 'Front desk', version: '4.2.1', checked: CHECKED },
  { label: 'Parking passes', state: 'up', group: 'Front desk', version: '2.8.0', checked: CHECKED },
  { label: 'Waste pickup', state: 'up', group: 'Street services', version: '1.9.3', checked: CHECKED },
  { label: 'Street lights', state: 'refused', group: 'Street services', reason: 'The service refused the check token.' },
  { label: 'Pool bookings', state: 'unreachable', group: 'Leisure', reason: 'No answer came back in 10 seconds.' },
] }, { parent: document.getElementById('services') });

mount('chart', { title: 'Requests for each hour', type: 'bar', categories: ['04:00', '05:00', '06:00', '07:00', '08:00'],
  series: [fill('chart-series', { label: 'Permits', values: [12, 18, 40, 86, 131] }),
    fill('chart-series', { label: 'Parking passes', values: [4, 9, 22, 54, 77] })],
  units: 'requests', x_label: 'Hour', y_label: 'Requests' }, { parent: document.getElementById('traffic') });

const sources = document.getElementById('sources');
mount('source-status', { label: 'Address register', state: 'ready', checked: CHECKED }, { parent: sources });
mount('source-status', { label: 'Opening hours', state: 'stale', checked: '2031-05-11T08:00Z' }, { parent: sources });
mount('source-status', { label: 'Search index', state: 'error', reason: 'The index build stopped at step 3 of 5.' },
  { parent: sources });

mount('skeleton', { label: 'Loading the incident history', lines: 4 }, { parent: document.getElementById('history') });
