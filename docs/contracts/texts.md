# Kit texts

This list has the key and the English text of each kit text that a page can translate with `setLocale`. [Locale](locale.md) gives the rules. `python3 -B tools/texts.py --write` writes this file from `src/locale/texts.json`.

A control can have a key for its label and a key with the end `_name` for its accessible name, for example `upload.remove` and `upload.remove_name`. Translate the two keys together. If only one has a translation, the other is in English.

| Key | English text |
|---|---|
| `action.cancel` | `Cancel` |
| `action.cancel_name` | `Cancel {name}` |
| `action.canceled` | `Canceled. The request did not leave this device.` |
| `action.canceled_unknown` | `Canceled. No receipt came back, so it is possible that the service did the action.` |
| `action.code` | `Code: {code}.` |
| `action.confirm_stopped` | `The device stopped this action: {reason} Confirm that you still want it.` |
| `action.done` | `Done` |
| `action.no_receipt` | `No receipt came back.` |
| `action.not_done` | `Not done` |
| `action.not_sent` | `The action was not sent.` |
| `action.pending` | `Pending` |
| `action.retry` | `Retry` |
| `action.retry_name` | `Retry {name}` |
| `action.saved_before_edit` | `Saved the values from before your last edit. Save again to send the edit.` |
| `action.send_again` | `Send again` |
| `action.service` | `Service: {service}.` |
| `action.state_name` | `{state}: {name}` |
| `action.status` | `{state}: {message}` |
| `action.stopped` | `Stopped` |
| `action.unconfirmed` | `The request did not leave this device. Confirm the action and try again.` |
| `action.waiting` | `Waiting for a connection.` |
| `actor.agent` | `Agent` |
| `actor.human` | `Person` |
| `actor.system` | `System` |
| `approval.approve` | `Approve` |
| `approval.approved` | `Approved` |
| `approval.at` | `at {time}` |
| `approval.awaiting` | `Awaiting decision` |
| `approval.by` | `by {name}` |
| `approval.by_at` | `by {name} at {time}` |
| `approval.confirm_approve` | `Confirm approval` |
| `approval.confirm_reject` | `Confirm rejection` |
| `approval.mark` | `Approval: {state}` |
| `approval.none` | `No items need a decision. Check again later.` |
| `approval.pending` | `Pending approval` |
| `approval.reject` | `Reject` |
| `approval.rejected` | `Rejected` |
| `approval.unavailable` | `Unavailable` |
| `author.agent` | `agent` |
| `author.full` | `Author: {name} ({type}, {id})` |
| `author.human` | `human` |
| `author.line` | `Author: {type} {id}` |
| `author.line_name` | `Author: {type} {id} ({name})` |
| `author.same` | `Author: same as the message` |
| `author.short` | `Author: {type}, {id}` |
| `author.system` | `system` |
| `bound.model_text` | `Model text` |
| `card.collapse` | `Collapse` |
| `card.collapse_all` | `Collapse all` |
| `card.collapse_name` | `Collapse {title}` |
| `card.controls` | `{label}: card controls` |
| `card.date` | `Date: {date}` |
| `card.expand` | `Expand` |
| `card.expand_all` | `Expand all` |
| `card.expand_name` | `Expand {title}` |
| `card.none` | `No cards. Change the request, or try again later.` |
| `chart.help` | `Use arrow keys to move between points. Each value starts with its series number.` |
| `chart.hide` | `Hide data table` |
| `chart.point` | `{series}, {category}: {value}` |
| `chart.show` | `Show data table` |
| `check.failed` | `Failed` |
| `check.passed` | `Passed` |
| `check.pending` | `Pending` |
| `check.unknown` | `Unknown` |
| `common.no` | `No` |
| `common.no_value` | `No value` |
| `common.notification` | `Notification` |
| `common.read_less` | `Read less` |
| `common.read_more` | `Read more` |
| `common.separator` | `, ` |
| `common.yes` | `Yes` |
| `comparison.base` | `Base` |
| `comparison.difference` | `Compared with {base}` |
| `comparison.missing` | `Not known: {text}` |
| `comparison.pick` | `Recommended` |
| `comparison.reason` | `Reason` |
| `copy.code` | `Copy code` |
| `copy.copied` | `Copied` |
| `copy.copy` | `Copy` |
| `copy.details` | `Copy technical details` |
| `copy.not_copied` | `Not copied` |
| `copy.not_copied_help` | `Not copied. Select the text and copy it.` |
| `copy.reference` | `Copy reference` |
| `copy.reference_value` | `Reference: {reference}` |
| `diff.added` | `Added` |
| `diff.after` | `After` |
| `diff.before` | `Before` |
| `diff.changed` | `Changed` |
| `diff.count_added` | `other: {count} added` |
| `diff.count_changed` | `other: {count} changed` |
| `diff.count_removed` | `other: {count} removed` |
| `diff.count_unchanged` | `other: {count} unchanged` |
| `diff.no_changes` | `no changes` |
| `diff.none` | `No changes. You do not need to review these versions.` |
| `diff.none_part` | `No changes. You do not need to review this part.` |
| `diff.removed` | `Removed` |
| `diff.total` | `In all: {counts}.` |
| `diff.unchanged` | `Unchanged` |
| `diff.versions` | `{before} to {after}` |
| `disclosure.agree` | `Agree` |
| `disclosure.agreed` | `Agreed` |
| `disclosure.changed` | `{result}. That was for the earlier data. The data changed, so decide again.` |
| `disclosure.contract` | `Contract: {name}` |
| `disclosure.decline` | `Decline` |
| `disclosure.declined` | `Declined` |
| `disclosure.destination` | `Goes to: {destination}` |
| `disclosure.exact` | `Exact` |
| `disclosure.fields` | `Data that goes` |
| `disclosure.generalized` | `Generalized` |
| `disclosure.generalized_start` | `Start of a generalized part:` |
| `disclosure.hop` | `Hop {number} of {count}:` |
| `disclosure.insecure` | `You cannot decide here, because the page has no secure connection.` |
| `disclosure.legend` | `A dotted line marks a generalized part. A double line marks a token.` |
| `disclosure.no_actions` | `You cannot decide now.` |
| `disclosure.no_retention` | `Retention: not stated` |
| `disclosure.no_value` | `A token goes in the place of the value.` |
| `disclosure.open` | `Open the contract` |
| `disclosure.preparing` | `Preparing` |
| `disclosure.retention` | `Retention: {retention}` |
| `disclosure.route` | `Route` |
| `disclosure.span_end` | `End of the part.` |
| `disclosure.text` | `Text that goes` |
| `disclosure.token` | `Token` |
| `disclosure.token_start` | `Start of a token:` |
| `disclosure.waiting` | `Waiting for your decision` |
| `field.amount` | `Give an amount as digits, for example 12 or 12{mark}50.` |
| `field.amount_decimals` | `one: Give at most {count} decimal.`<br>`other: Give at most {count} decimals.` |
| `field.amount_digits` | `Give an amount with at most 30 digits.` |
| `field.amount_group` | `Do not use a group mark. Use {mark} for decimals.` |
| `field.amount_whole` | `Give a whole amount with no decimals.` |
| `field.choices_max` | `one: Select at most {count} choice.`<br>`other: Select at most {count} choices.` |
| `field.choices_min` | `one: Select at least {count} choice.`<br>`other: Select at least {count} choices.` |
| `field.choose` | `Choose an option` |
| `field.clear` | `Remove the answer: {label}` |
| `field.date` | `Give a date that exists, as YYYY-MM-DD, for example 2026-12-01.` |
| `field.date_between` | `Give a date from {low} to {high}.` |
| `field.date_max` | `Give a date on or before {high}.` |
| `field.date_min` | `Give a date on or after {low}.` |
| `field.date_time` | `Give a date and time that exist.` |
| `field.end_before_start` | `The end date is before the start date.` |
| `field.end_date` | `End date` |
| `field.end_exists` | `Give an end date that exists.` |
| `field.end_outside` | `The end date is outside the range.` |
| `field.keep_choice` | `Keep my choice` |
| `field.maximum` | `Maximum` |
| `field.maximum_name` | `{label} Maximum number` |
| `field.minimum` | `Minimum` |
| `field.minimum_name` | `{label} Minimum number` |
| `field.more` | `More about this question` |
| `field.need_answer` | `Give an answer.` |
| `field.need_choice` | `The base value changed. Select the value to keep first.` |
| `field.no` | `No` |
| `field.no_match` | `No match` |
| `field.number` | `Give a number, for example 12 or 12.5.` |
| `field.number_between` | `Give a number from {low} to {high}.` |
| `field.number_max` | `Give a number of at most {high}.` |
| `field.number_min` | `Give a number of at least {low}.` |
| `field.number_name` | `{label} number` |
| `field.off` | `Off` |
| `field.on` | `On` |
| `field.range_number` | `Give a number.` |
| `field.range_order` | `The low value must be at most the high value.` |
| `field.range_outside` | `The number is outside the range {minimum} to {maximum}.` |
| `field.range_step` | `Step size is {step}. Start at {minimum}.` |
| `field.remove` | `Remove {name}` |
| `field.search` | `Search {label}` |
| `field.start_date` | `Start date` |
| `field.start_exists` | `Give a start date that exists.` |
| `field.start_outside` | `The start date is outside the range.` |
| `field.state_base` | `Base value` |
| `field.state_base_changed` | `Base changed` |
| `field.state_invalid` | `Invalid` |
| `field.state_now` | `Now {value}` |
| `field.state_proposed` | `Not confirmed` |
| `field.state_stale` | `Not current` |
| `field.time` | `Give a time that exists, as HH:MM.` |
| `field.time_max` | `Give a time at or before {high}.` |
| `field.time_min` | `Give a time at or after {low}.` |
| `field.time_step` | `other: Use steps of {count} minutes from {start}.` |
| `field.time_zone` | `Time zone {zone}` |
| `field.unanswered` | `Not answered` |
| `field.unknown` | `I do not know` |
| `field.use_new` | `Use the new value` |
| `field.use_value` | `Use {value}` |
| `field.yes` | `Yes` |
| `form.bad_initial` | `{label}: the initial value is not valid for the action.` |
| `form.bad_value` | `{label}: the value is not valid for the action.` |
| `form.changed` | `Changed` |
| `form.choose_type` | `Choose an edit type.` |
| `form.correction` | `Correction` |
| `form.correction_help` | `The old value was wrong.` |
| `form.edit` | `Edit {label}` |
| `form.edit_changed` | `Edit {label}: {value}, {state}` |
| `form.edit_type` | `Edit type` |
| `form.edit_value` | `Edit {label}: {value}` |
| `form.judgment` | `Judgment` |
| `form.judgment_help` | `The old value was not wrong. I chose a different value.` |
| `form.need_field` | `The form needs at least one field that a person can edit.` |
| `form.no_changes` | `No changes to send.` |
| `form.open_editor` | `Save or cancel this field first.` |
| `form.override` | `Override` |
| `form.override_help` | `I replace a value from a rule, a service or an agent.` |
| `form.read_only` | `Read-only` |
| `form.save` | `Save` |
| `freshness.current` | `Current` |
| `freshness.needs_check` | `Needs a check` |
| `freshness.new_locator` | `New locator: {label}` |
| `freshness.new_result` | `New result: {label}` |
| `freshness.not_permitted` | `Not permitted: {reason}` |
| `freshness.open` | `Open` |
| `freshness.replaced` | `Replaced` |
| `freshness.state_reason` | `{state}: {reason}` |
| `freshness.stated` | `Stated {date}` |
| `freshness.unknown` | `Not known if current` |
| `freshness.unknown_reason` | `The page gave a state that this kit does not know.` |
| `grid.cell` | `a cell` |
| `grid.changed` | `Changed` |
| `grid.choice` | `Give one of these choices: {choices}.` |
| `grid.choices` | `Choices: {choices}.` |
| `grid.not_saved` | `Not saved. {reason}` |
| `grid.read_only` | `This cell is read-only.` |
| `grid.too_long` | `other: Give a text of {count} characters at most.` |
| `group.add` | `Add {item}` |
| `group.added` | `{item} added.` |
| `group.at_least` | `one: A group needs at least {count} item.`<br>`other: A group needs at least {count} items.` |
| `group.at_most` | `one: A group has at most {count} item.`<br>`other: A group has at most {count} items.` |
| `group.item` | `{item} {number}` |
| `group.remove` | `Remove` |
| `group.remove_item` | `Remove {item}` |
| `group.removed` | `{item} removed.` |
| `image.close` | `Close image` |
| `image.failed` | `Image failed to load.` |
| `image.failed_name` | `Image failed to load. {alt}` |
| `image.full` | `Full-size image` |
| `image.image` | `Image` |
| `image.loaded` | `Image loaded.` |
| `image.loading` | `Loading image.` |
| `image.open` | `Open image at full size` |
| `image.open_name` | `Open image at full size: {alt}` |
| `nav.current` | `Current` |
| `nav.done` | `Done` |
| `nav.later` | `Next` |
| `nav.next` | `Next` |
| `nav.next_name` | `Next page` |
| `nav.page` | `Page {page}` |
| `nav.previous` | `Previous` |
| `nav.previous_name` | `Previous page` |
| `nav.step` | `Step {step} of {steps}` |
| `progress.unknown` | `Unknown` |
| `progress.value` | `{value} of {maximum}` |
| `question.answer` | `Answer` |
| `question.answer_name` | `Answer the question: {label}` |
| `question.answered` | `Answered` |
| `question.change` | `Change` |
| `question.change_name` | `Change the answer: {label}` |
| `question.none` | `No answer given` |
| `question.proposed` | `Proposed by {name} ({type}). You did not confirm this answer.` |
| `question.range` | `{low} to {high}` |
| `question.refuse` | `Do not use` |
| `question.saved` | `Saved` |
| `question.show_form` | `Show all questions` |
| `question.skip` | `Skip` |
| `question.use` | `Use this answer` |
| `queue.actions` | `Actions` |
| `queue.closed` | `The queue is closed.` |
| `queue.count_not_done` | `other: {count} not done` |
| `queue.count_pending` | `other: {count} pending` |
| `queue.count_unreadable` | `other: {count} unreadable` |
| `queue.dismiss` | `Dismiss` |
| `queue.dismiss_name` | `Dismiss {name}` |
| `queue.earlier` | `Waiting for an earlier action.` |
| `queue.full` | `other: The device holds {count} pending actions. Wait until the device sends them.` |
| `queue.none` | `No pending actions.` |
| `queue.not_kept` | `The device cannot keep the action.` |
| `queue.not_removed` | `The device cannot remove the action. Try again.` |
| `queue.queued` | `Queued: {time}` |
| `queue.rejected` | `The service rejected the action.` |
| `queue.same_key` | `The queue has an action with this key.` |
| `queue.saved_unreadable` | `A saved action that this version cannot read` |
| `queue.summary` | `{counts}.` |
| `queue.too_large` | `The action is too large for the queue.` |
| `queue.too_old` | `The action waited too long. The device did not send it.` |
| `queue.too_old_tried` | `The action waited too long. The device does not send it again.` |
| `queue.unreadable` | `Unreadable` |
| `refusal.actor` | `Actor check failed.` |
| `refusal.details` | `Technical details` |
| `refusal.message` | `Refused message` |
| `refusal.message_said` | `Refused message.` |
| `refusal.next` | `Ask for this content again. If the refusal shows again, tell the owner of the application.` |
| `refusal.node` | `Refused: the kit has no element for this node.` |
| `refusal.part` | `The thread refused a part of the message from {who}.` |
| `refusal.part_type` | `The kit does not know this part type, so it does not show the part.` |
| `refusal.reason` | `This content did not show because it did not match the rules of the application.` |
| `replay.cannot_show` | `The component {component} cannot show the stored values.` |
| `replay.captured` | `This is the stored screen of {time}. It is read-only.` |
| `replay.component` | `Component {component} {version}` |
| `replay.details` | `Record details` |
| `replay.fallback` | `fallback` |
| `replay.fallback_reason` | `fallback: {reason}` |
| `replay.from` | `From {who}` |
| `replay.full` | `Replay.` |
| `replay.kit` | `Kit release {version}` |
| `replay.label` | `Replay` |
| `replay.locale` | `Locale {locale}` |
| `replay.message` | `Message` |
| `replay.no_component` | `The component {component} {version} is not available.` |
| `replay.no_image` | `The record does not contain the image file.` |
| `replay.no_theme` | `The theme {theme} is not available.` |
| `replay.no_value` | `The record does not contain each bound value.` |
| `replay.not_permitted` | `The page does not permit the component {component} in a replay.` |
| `replay.partial` | `Partial replay.` |
| `replay.refused` | `The replay did not show because the record did not match the rules of the replay.` |
| `replay.rows` | `other: The record has {stored} of {count} rows.` |
| `replay.rows_label` | `Stored rows of {source}` |
| `replay.source` | `Source {source}, version {version}` |
| `replay.theme` | `Theme {theme}` |
| `rich_text.bullets` | `Bulleted list` |
| `rich_text.code` | `Inline code` |
| `rich_text.code_block` | `Code block` |
| `rich_text.emphasis` | `Emphasis` |
| `rich_text.enter_text` | `Enter text.` |
| `rich_text.formats` | `Text formats` |
| `rich_text.heading_level` | `A heading cannot skip a level. Use {heading} first.` |
| `rich_text.heading_one` | `Heading 1` |
| `rich_text.heading_three` | `Heading 3` |
| `rich_text.heading_two` | `Heading 2` |
| `rich_text.limit` | `The edit does not fit the rich text rules. Use less text or formatting.` |
| `rich_text.link` | `Link` |
| `rich_text.link_address` | `Link address` |
| `rich_text.link_apply` | `Apply link` |
| `rich_text.link_controls` | `Link address controls` |
| `rich_text.link_refused` | `Enter a link address that this page permits.` |
| `rich_text.link_select` | `Select text in one paragraph, heading or list item to add a link.` |
| `rich_text.none` | `No text. Ask for the text again.` |
| `rich_text.numbers` | `Numbered list` |
| `rich_text.opens` | `Opens {address}` |
| `rich_text.paragraph` | `Paragraph` |
| `rich_text.quote` | `Quote` |
| `rich_text.shortcut` | `Control or Command + {key}` |
| `rich_text.strong` | `Strong` |
| `rich_text.too_large` | `The edit is too large. Use less text or formatting.` |
| `run.arguments` | `Arguments` |
| `run.change` | `{name}: {state}` |
| `run.done` | `Done` |
| `run.earlier` | `one: {label} ({count} earlier step not shown)`<br>`other: {label} ({count} earlier steps not shown)` |
| `run.ended` | `The run ended before this step finished.` |
| `run.failed` | `Failed` |
| `run.in_progress` | `In progress` |
| `run.pending` | `Pending` |
| `run.result` | `Result` |
| `run.running` | `Running` |
| `run.skipped` | `Skipped` |
| `run.steps` | `Run steps` |
| `run.stopped` | `The run stopped with an error.` |
| `run.tool` | `Tool` |
| `service.change` | `{service}: {state}.` |
| `service.group` | `Group: {group}` |
| `service.label` | `Service status` |
| `service.none` | `No services. Check again later.` |
| `service.reason` | `Reason: {reason}` |
| `service.refused` | `Refused` |
| `service.unreachable` | `Unreachable` |
| `service.up` | `Up` |
| `service.version` | `Version: {version}` |
| `source.bad_address` | `The source address is invalid.` |
| `source.bad_request` | `The request is not valid.` |
| `source.bad_result` | `The source gave a result that is not valid.` |
| `source.checked` | `Checked: {time}` |
| `source.citation` | `Citation` |
| `source.empty` | `Empty` |
| `source.error` | `Error` |
| `source.excerpt` | `Source excerpt` |
| `source.failed` | `The source failed.` |
| `source.last_checked` | `Last checked: {time}` |
| `source.mark_empty` | `The marked text is empty.` |
| `source.mark_outside` | `The marked text is outside the passage.` |
| `source.marked` | `Marked text: {text}` |
| `source.name` | `Source: {source}` |
| `source.name_locator` | `Source: {source}, {locator}` |
| `source.no_address` | `The source address is missing.` |
| `source.no_answer` | `The source did not answer.` |
| `source.no_records` | `No records. Add a record, or try again later.` |
| `source.no_source` | `The source and its address are missing.` |
| `source.none` | `No source given. Ask for the source before you use this text.` |
| `source.open` | `Open source` |
| `source.open_name` | `Open source: {source}` |
| `source.ready` | `Ready` |
| `source.stale` | `Stale` |
| `source.too_old` | `The data is older than the limit.` |
| `step_list.actor` | `Who: {actor}` |
| `step_list.added` | `New step: {title}` |
| `step_list.change` | `{title}: {state}` |
| `step_list.done` | `Done` |
| `step_list.due` | `Due: {date}` |
| `step_list.in_progress` | `In progress` |
| `step_list.late` | `Late` |
| `step_list.order` | `The order of the steps changed` |
| `step_list.reason` | `Reason: {text}` |
| `step_list.removed` | `Removed: {title}` |
| `step_list.skipped` | `Skipped` |
| `step_list.to_do` | `To do` |
| `table.all` | `All` |
| `table.ascending` | `{column}, ascending` |
| `table.cite` | `Source` |
| `table.cite_close` | `Close source` |
| `table.cite_name` | `Source of {column}, {row}` |
| `table.column_name` | `{column}:` |
| `table.descending` | `{column}, descending` |
| `table.details` | `Details` |
| `table.details_empty` | `Details for empty key` |
| `table.details_name` | `Details for {key}` |
| `table.group` | `one: {value} ({count} row)`<br>`other: {value} ({count} rows)` |
| `table.group_by` | `Group by` |
| `table.loading` | `Loading the rows.` |
| `table.no_columns` | `No other columns.` |
| `table.no_group` | `No group` |
| `table.no_sort` | `No sort` |
| `table.none` | `No rows. Change the request, or try again later.` |
| `table.none_filter` | `No rows. Change the filter, or try again later.` |
| `table.none_match` | `No rows agree with the view.` |
| `table.none_open` | `No rows are open.` |
| `table.row_details` | `Row details` |
| `table.rows` | `Rows {first} to {last} of {total}. Page {page} of {pages}.` |
| `table.sort` | `Sort:` |
| `table.sorted_ascending` | `Sorted by {column}: ascending.` |
| `table.sorted_descending` | `Sorted by {column}: descending.` |
| `table.status` | `Status` |
| `thread.earlier` | `other: {count} earlier messages.` |
| `thread.error` | `Error: {message}` |
| `thread.error_code` | `Error: {message} ({code})` |
| `thread.fallback` | `{label} (fallback)` |
| `thread.fallback_reason` | `{label} (fallback: {reason})` |
| `thread.first_error` | `The first error: {error}` |
| `thread.follow_up` | `Follow-up` |
| `thread.follow_up_from` | `Follow-up from {who}` |
| `thread.follow_up_refused` | `The thread refused the follow-up: {reason}` |
| `thread.follow_up_said` | `Follow-up, {who}: {text}` |
| `thread.ignored` | `one: The thread ignored {count} event that is not valid.`<br>`other: The thread ignored {count} events that are not valid.` |
| `thread.lock` | `lock {lock}` |
| `thread.message_error` | `Error in the message from {who}: {error}` |
| `thread.message_from` | `Message from {who}` |
| `thread.more_notices` | `other: {count} more refusals or errors.` |
| `thread.notice` | `Notice from {who}` |
| `thread.partial` | `Partial` |
| `thread.producer` | `Producer: {items}` |
| `thread.row_value` | `Value from the row: {slot}` |
| `thread.row_value_said` | `[value from the row: {value}]` |
| `thread.said` | `{who}: {summary}` |
| `thread.said_component` | `{who}: the component {component}` |
| `thread.said_message` | `{who}: a message` |
| `thread.source_failed` | `The source of events failed.` |
| `thread.started` | `{who} started a message.` |
| `thread.thread` | `Thread` |
| `thread.who` | `{name}, {type}` |
| `upload.bad_type` | `This file type is not accepted. Accepted types: {types}.` |
| `upload.bytes` | `one: {count} byte`<br>`other: {count} bytes` |
| `upload.choose` | `Choose files` |
| `upload.done_files` | `one: Done: {count} file.`<br>`other: Done: {count} files.` |
| `upload.drop` | `or drop files here` |
| `upload.duplicate` | `This file is already in the list.` |
| `upload.gb` | `{size} GB` |
| `upload.kb` | `{size} kB` |
| `upload.limit_files` | `one: {count} file maximum.`<br>`other: {count} files maximum.` |
| `upload.limit_size` | `Each file: {size} maximum.` |
| `upload.limit_types` | `Accepted types: {types}.` |
| `upload.list` | `Files` |
| `upload.mb` | `{size} MB` |
| `upload.no_receipt` | `one: No receipt came back for {count} file.`<br>`other: No receipt came back for {count} files.` |
| `upload.not_done_files` | `one: Not done: {count} file.`<br>`other: Not done: {count} files.` |
| `upload.refused` | `{name}: {reason}` |
| `upload.remove` | `Remove` |
| `upload.remove_name` | `Remove {name}` |
| `upload.to_upload` | `one: {count} file to upload.`<br>`other: {count} files to upload.` |
| `upload.too_large` | `This file is larger than the limit of {size}.` |
| `upload.too_many` | `one: Too many files. The limit is {count} file.`<br>`other: Too many files. The limit is {count} files.` |
| `upload.unavailable` | `This upload is not available.` |
| `upload.upload` | `Upload` |
| `upload.uploading` | `Uploading` |
| `upload.uploading_files` | `one: Uploading {count} file.`<br>`other: Uploading {count} files.` |
