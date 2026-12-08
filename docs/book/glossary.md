# Glossary

## Accessibility

The ability to use a page with different ways to read and operate it, such as a [screen reader](#screen-reader) or a keyboard.

## Accessible name

The name that a browser makes available for a page element. A [screen reader](#screen-reader) can read the name of a button, a field or a card.

## Action

A call to a [tool](#tool) with specified [arguments](#arguments), such as a renewal of loan `L-1`. The kit uses an [action request](#action-request) to ask the application to make that call.

## Action binding

The settings that page code gives an action control. The binding sets the tool and label. It can also set arguments, editable fields and a [confirm step](#confirm-step).

## Action request

The data for one attempt to send an action. It gives the tool, the arguments, a [request ID](#request-id) and an [idempotency key](#idempotency-key). A request from a form can also give [typed edits](#typed-edit).

## Actor

The identity of a person, agent or system in the application. An actor has a type and an ID. For example, Loan helper has type `agent` and ID `loan-helper`.

## Actor hook

A function from the application that gives the expected actor for a message. The checked loan thread uses the known local helper.

## Agent

A program that takes a request and can send messages or propose actions. It can use a [model](#model) to make an answer.

## API

An interface that code uses to request data or an operation. A page can call the API of a [service](#service) to request a loan renewal.

## Age limit

The maximum time that the application permits a queued action to wait before the device refuses to send it.

## Arguments

Named input values for a [tool](#tool), such as the ID of the loan to renew.

## Area

A named part of the page where a [Compose](#compose) tree can replace the earlier content.

## Arrange

The level that lets a model choose and order permitted items in a named [region](#region).

## Author

The [actor](#actor) credited for a component's content.

## Authorship slot

A [slot](#slot) that carries the author's type and ID and can also carry a name.

## Authority

Permission to read data or to request a change. The loan service checks whether the person can renew the loan.

## Bound source

A named set of rows and column definitions that page code supplies to a component. The loan table names the source `loans` to get its rows.

## Bound value

A checked figure or other value that page code supplies with a label and meaning. A fill can name it. For example, the loan card shows the open loan count with its unit and subject from the page.

## Card

A [component](#component) that shows a title and can show a summary and other details.

## Case

A question with a level of control, a policy, binding information and checks for the answer.

## Case runner

The program that gives a case to a command and checks its output. The loan desk uses fixed trees as the command output.

## Case score

The fraction of scored cases that pass. The runner leaves out skipped cases.

## Catalog

The set of [component contracts](#contract) that the kit supplies.

## Check score

The fraction of scored checks that pass. The runner leaves out skipped checks.

## Citation

The name of a source and a [locator](#locator) that lets a person find it. The loan desk card cites record `L-1` in the loan register.

## Color mode

The choice of the light or dark values of a [theme](#theme). The page can make that choice or follow the browser preference.

## Component

A reusable part of a page, such as a card or a button. The kit offers components as custom HTML elements.

## Compose

The level that lets a model give a [tree](#tree) of permitted components and groups for a named [area](#area).

## Confirm step

A step that shows a message from the page and asks the person to accept or cancel before the kit sends the request.

## Conformance set

Versioned inputs and expected results that a runner uses to check an implementation against a contract.

## Contract

The rules for a component. A contract declares the data the component accepts and lists its states, [tokens](#token) and [accessibility](#accessibility) rules. For example, the loan card requires a title and permits a date.

## Contract version

The version number in a component contract. The kit uses the version of the contract and the version in the fill to check if they agree.

## Contrast

The difference in brightness between two colors, given as a ratio. For example, dark text on a white card has more contrast than white text on the same card.

## Control target

The area that a person can click or tap to operate a control. For example, the target for Renew includes the button around the word.

## Correction edit

A [typed edit](#typed-edit) that replaces an incorrect value with a correct value.

## Correction message

Instructions from the kit for fixing errors in a fill. For example, the message can tell the desk to give the date as `YYYY-MM-DD`.

## CSS custom property

A named CSS value that a style rule can read. The names of the kit's custom properties start with `--mu-`.

## Density

The amount of space that the page and its components use for text, gaps and controls. Comfortable and compact density use different values for these items and keep the same touch minimum.

## Done

The state of an action after the kit accepts a [receipt](#receipt) that reports success.

## Editable field

A form field whose value a person can change. An [action binding](#action-binding) sets which fields can supply values to the request.

## Edit type

The reason category that a person chooses for a [typed edit](#typed-edit). The three types are [judgment](#judgment), [correction](#correction-edit) and [override](#override).

## Editor

The person who makes a typed edit. Page code gives the editor's type and ID in the action binding.

## Envelope

The data for one message. It identifies the [actor](#actor) and carries the [message parts](#message-part). For example, one envelope carries the identity of Loan helper, an opening sentence and the return-date card.

## Error code

A stable name for a kind of error that the kit finds. For example, `missing-required` can tell the desk that it must give the card a title.

## Error path

The location of the problem in the input. For example, `data.title` points to the title inside a fill's `data` object.

## Event

One input item that the thread's reader processes. For example, an event can start a message or give the reader another piece of text for it.

## Field

A named item in the data of a [fill](#fill), such as `title`.

## Fill

Data for one component. A fill gives the component name, the [contract version](#contract-version) and the field values. It can also give [slots](#slot). For example, the loan card fill gives `Tide tables` as the title and `2026-05-06` as the date.

## Fill level

The level that lets a model supply data for one component at a place the page chose.

## Final message

A completed message. The reader marks a text message final when it accepts the message's end event. A complete [snapshot](#snapshot) can also give a final message.

## Fixture

Fixed test data or code that supplies a known result for an example. The loan desk uses synthetic fixtures.

## Fixed region

Named page content that a Compose tree cannot move, hide or replace. The loan desk keeps its source note in a fixed region.

## Focus

The current target of keyboard input. A visible focus mark helps a person find that target.

## Follow-up

A question that a person starts from displayed content. The loan desk asks for an explanation of the loan in the row that the person selects.

## Forced colors

A browser mode that uses a limited set of system colors in place of page colors.

## Idempotency key

A value that identifies one action across its attempts. For example, if a renewal succeeds but its reply does not arrive, the service uses the same key on the [retry](#retry) to find the first result without renewing the loan again.

## Judgment

A [typed edit](#typed-edit) in which a person chooses a different value when the earlier value was acceptable.

## Level of control

The choice of which decisions the page makes and which choices it gives the model. The levels are Fill, Arrange and Compose.

## Locator

The address of a source or a place within it. The sample citation uses a fragment that ends in `#L-1` to point to one loan record.

## Message part

One item in an [envelope](#envelope), such as text or a component fill.

## Model

Software that can generate an answer from input, such as a question and loan data. An application can ask it for values that fit a component.

## Model brief

Text that the kit makes from selected component contracts to tell a model which fields and rules apply.

## Offline queue

A list of checked action requests that the device keeps until it can send them or remove them. For example, a renewal can wait here during a loss of connection.

## Offline source

Application code that can supply saved records for a read. It gives their state and, when it has records to show, their checked time.

## Override

A [typed edit](#typed-edit) in which a person replaces a value from a rule, service or agent with their own decision.

## Page

The application code and HTML that choose what the browser shows, where it shows it and what the person can do.

## Partial message

A text message whose start the reader accepted and whose end it has yet to accept. The thread marks it Partial, even if the source stops with more words missing.

## Pending

The state of an action that waits for a [receipt](#receipt). If the reply is missing, the kit can offer Retry while the action stays Pending.

## Policy

A declaration in page code that sets the choices and limits for answers. The loan desk policy permits a stack with a card and a table.

## Principal

An identifier for the person or account whose credentials the application uses to send an action. A loan queue can belong to one member of one library.

## Producer

The part of the application that makes an answer. For example, the desk uses one fixture for the explanation and another for the card.

## Producer record

Information the application gives about the [producer](#producer) of one agent message. It names the producer and can give the model and the version of the content it used.

## Provenance

Information about who wrote content and where it came from. The loan desk shows the author and a [citation](#citation) on the card.

## Receipt

Data that reports the outcome of an action request. The kit matches it to the pending action. For example, the renewal fixture returns its saved receipt for the same key. An accepted receipt with `ok: true` lets the kit show Done. A receipt with `ok: false` reports that the action did not succeed.

## Reduced motion

A system preference that the browser exposes. The kit uses it to reduce animation and transitions.

## Refusal

The result of rejecting data that fails a check. For example, if the loan card gets a number for its title, it shows text that says why the answer did not show and what the person can do next.

## Region

A named part of the page where an [Arrange](#arrange) fill can put an ordered list of permitted items.

## Replay record

Saved data for a read-only view of earlier content. For example, it can keep a loan card and the source rows it showed.

## Request ID

A value that identifies one attempt to send an action. A retry gets a new request ID and keeps the same [idempotency key](#idempotency-key).

## Retention

The time after which the queue can remove eligible records from the store.

## Retry

Another attempt to send the same action after a receipt fails to arrive. The kit gives the attempt a new [request ID](#request-id).

## Role

The kind of element the browser exposes to assistive software. For example, Renew has the role `button` and the name `Renew`.

## Row key

A column value that identifies one row in a source. Two loans can have the same title but have different loan IDs.

## Scale

A set of named steps for a design choice. For example, the loan desk uses one step for gaps within a group and a larger step between groups.

## Screen reader

Software that reads the names, text and states of page elements to a person.

## Service

A program that supplies data or applies changes through its [API](#api).

## Session

The current use of part of an application. A bound session is a session whose identifier page code attaches to an element so the kit can check results for that part of the page.

## Slot

A named place in a fill for information about its content. For example, the `authorship` slot credits Loan helper for the loan card.

## Snapshot

An event that supplies a whole component fill for a message. For example, one snapshot gives the full return-date card.

## Stable contract

The interface whose changes follow the compatibility rules of the kit release.

## Stale

The state of a saved record that may be out of date. The loan desk can still show its date with the time of its last check.

## State

A value that tells which condition a message, component or action is in. For example, the loan desk gives a complete message the state `final`.

## Stream

Events that a source supplies in order. The reader can use them as they arrive to build and update messages.

## Template

The fixed words of a follow-up, with named places for values. The loan desk uses `{title}` for the title from the selected row.

## Theme

A set of [token](#token) values that gives the page a particular look.

## Theme pack

A style sheet that sets the kit's color, corner and shadow tokens.

## Thread

The list of messages in a conversation. It shows each valid message with its writer and keeps the messages in the order they first appear.

## Token

A named design decision, such as the text color or the space between related items. The kit exposes tokens as [CSS custom properties](#css-custom-property). The page groups and card share `--mu-space-2`. The form uses `--mu-space-3` for its gap.

## Tool

A named operation that the application can ask its code or a service to perform. For example, the loan desk can call a renewal tool with `L-1` as the loan ID.

## Tree

A group of nodes that starts with one root. A layout node can hold child nodes. For example, a loan desk stack can hold a card and a table.

## Trust boundary

A place where data crosses into code that must decide what to accept.

## Typed edit

A record of a field change. It gives the field, an edit type, the old and new values, the person and the time of the change.

## View operation

A change to the display of source rows, such as a sort or a filter. It changes what the person sees without changing the records.
