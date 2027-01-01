// The service worker of the offline queue example. The application owns this file. It gives the kit the list of
// the files of the page. The kit keeps only these files, so the page loads offline. It keeps no API response.
// tests/browser/queue.js checks that the list has each file that the page loads.
// tests/worker.test.mjs checks that the list has each kit module.
importScripts('../../src/offline/worker.js');

const PAGE = [
  'queue.html', 'queue.js',
];
const EXAMPLES = [
  'docs.js', 'docs.json', 'examples.json', 'frame.css', 'frame.js', 'page.css',
];
const SRC = [
  'actions/follow-up.js',
  'actions/action.js', 'actions/service.js', 'components/chart.js', 'components/comparison.js', 'components/data-grid.js', 'components/dialog.js', 'components/disclosure-card.js', 'components/field-state.js', 'components/image.js',
  'components/index.js', 'components/mounted-update.js', 'components/navigation.js', 'components/page-states.js', 'components/panels.js', 'components/pending.js', 'components/popovers.js', 'components/progress.js', 'components/receipt.js', 'components/rich-text.js', 'components/run-steps.js', 'components/service-status.js', 'components/status.js', 'components/step-list.js',
  'components/table.js', 'components/upload.js', 'envelope/envelope.js', 'envelope/run-steps-events.js', 'kit.js', 'narration/check.js',
  'offline/queue.js', 'offline/source.js', 'offline/typed-value.js', 'offline/update.js', 'primitives/amount.js', 'primitives/badge.js', 'primitives/base.js', 'primitives/choice-list.js', 'primitives/date-time-fields.js', 'primitives/field-group.js',
  'primitives/fields.js', 'primitives/index.js',
  'primitives/multi-choice-field.js',
  'primitives/range-field.js', 'primitives/read-more.js', 'primitives/rich-text-field-edit.js', 'primitives/rich-text-field-model.js', 'primitives/rich-text-field.js', 'primitives/select-field.js', 'primitives/typed-fields.js',
  'render/arrange.js', 'render/bind.js', 'render/brief.js', 'render/catalog.js', 'render/compose.js', 'render/diagnostics.js', 'render/dom.js', 'render/error-codes.json',
  'render/locator.js', 'render/range.js', 'render/registry.js', 'render/resolve.js',
  'render/rich-text-value.js', 'render/rich-text.js', 'render/rules.js', 'render/validate.js', 'styles/page.css', 'thread/index.js', 'tokens/tokens.css',
  'observation.js', 'actions/binding-keys.json', 'render/bound-view.js', 'render/digest.js', 'source-kinds.js', 'update-order.js',
  'render/source.js',
  'render/source-view.js',
  'render/group.js',
  'render/group-view.js',
  'actions/follow-up.js',
  'render/follow-up-view.js',
  'render/freshness.js',
  'render/freshness-view.js',
  'session.js',
  'format.js', 'field-refusals.js', 'locale.js', 'locale/texts.json',
  'mugham.js', 'version.js', 'replay/mark.js', 'replay/record.js', 'replay/record-v1.schema.json', 'replay/show.js',
];
const CATALOG = [
  'accordion.json', 'action-button.json', 'action-queue.json', 'app-shell.json', 'approval-queue.json', 'avatar.json', 'badge.json', 'breadcrumbs.json', 'button.json', 'card-grid.json', 'card.json', 'chart-series.json',
  'chart.json', 'choice-cell.json', 'choice-field.json', 'citation.json', 'comparison-cell.json', 'comparison-row.json', 'comparison.json',
  'data-grid-column.json',
  'data-grid-row.json', 'data-grid.json', 'date-cell.json', 'date-field.json', 'date-range-field.json', 'date-time-field.json', 'diff-change.json',
  'diff-part.json', 'diff.json', 'dialog.json', 'disclosure-card.json', 'drawer.json', 'editable-form.json', 'empty-state.json', 'excerpt.json', 'fact.json', 'field.json',
  'field-group.json', 'form-card.json', 'form-line.json', 'form-section.json', 'grid.json', 'group-item.json', 'image.json', 'long-text-field.json', 'menu.json', 'multi-choice-field.json',
  'number-cell.json', 'number-field.json', 'pagination.json', 'plan.json', 'progress.json', 'quantity-field.json', 'queued-action.json', 'range-field.json', 'rich-code.json', 'rich-heading.json',
  'rich-link.json', 'rich-list.json', 'rich-paragraph.json', 'rich-quote.json', 'rich-span.json',
  'rich-text-field.json', 'rich-text.json', 'run-steps.json', 'schema/contract.schema.json', 'schema/defaults.json', 'schema/fill.schema.json',
  'schema/short.schema.json', 'select-field.json', 'service-status.json', 'skeleton.json', 'source-status.json', 'stack.json', 'status.json', 'step-list.json', 'steps.json', 'table-row.json', 'table.json',
  'tabs.json', 'text-cell.json', 'text.json', 'time-field.json', 'toast.json', 'toggle-field.json', 'tooltip.json', 'upload.json', 'yes-no-field.json',
];

mughamOffline.serve(self, { version: 'queue-example-31', files: [...PAGE, ...EXAMPLES.map((name) => '../' + name),
  ...SRC.map((name) => '../../src/' + name), ...CATALOG.map((name) => '../../catalog/' + name)] });
