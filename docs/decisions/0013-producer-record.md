# 0013: An optional producer record on an agent message

Status: proposed, 2026-12-03. Issue: mohanraj00/mugham#267.

## Context

An agentic application can get an answer from more than one producer, for example a small model on the device and a larger model on a server. A person must see which producer made an answer, and which model version and content version it used. Version 1 of the envelope has an `actor`, but no field for this record. Thus each application adds its own field, and the kit cannot show it.

The envelope contract is stable from release 1.0.0. The [compatibility statement](../COMPATIBILITY.md) lists the changes that a minor release can make. The list has a new part type, but no new envelope field. A new part type does not fit: the record is not content of the message, and an older kit shows an unknown part as a `fallback` part, which tells a person nothing true about the message.

The reader of release 1.0.0 and release 1.1.0 keeps only the fields of the envelope contract. It ignores each other key of an envelope and of the `metadata.mugham` object of an event. The schema refuses each other key of a message (`additionalProperties` is `false`). Thus an envelope with a `producer` key is not a valid envelope of release 1.1.0, and an older reader shows the message with no record.

## Options

### Option A: an optional `producer` field of the envelope

- The envelope gets the optional field `producer`, with the keys `label`, `model`, `content`, `lock`, `fallback` and `reason`. A stream gives it in `metadata.mugham.producer`, next to the actor.
- The compatibility statement adds "Add an optional envelope field" to the changes of a minor release.
- Advantages: the record stays apart from the content. An older kit ignores the field, so the message still shows, with no record. The envelope version stays `1`.
- Disadvantages: an older kit does not show the record, and it gives no signal that it ignored a field.

### Option B: a part type `producer`

- Advantages: a new part type is already a minor change.
- Disadvantages: the record is not content. An older kit shows a `fallback` part with the fixed fallback text in each message. A message can have parts in any order, so a part does not fit a record of the full message.

### Option C: envelope version 2

- Advantages: an older kit refuses the message, so a person never sees an answer with no record.
- Disadvantages: each consumer must change its reader for one optional field. This needs a major release.

## Decision

Implement option A.

- The record is optional. A message with no record is the same as in release 1.1.0.
- Only a message with the actor type `agent` can have a record. A record on a message of a person or of the system could show the content of a person as the content of a model. The kit refuses that message.
- Each text value is opaque, with 1 to 80 characters. The kit shows it only as text.
- A value that is not valid refuses the message, and the error names its path. An envelope with a `producer` key was not valid in release 1.1.0, so this rule refuses no envelope that was valid. A record that the kit cannot show honestly does not show.
- The kit ignores an unknown key of the record and of `model`, as it does for the actor. Thus a later minor release can add a key.
- `reason` needs `fallback` equal to `true`. A reason with no fallback is not true about the answer.
- An `ACTIVITY_SNAPSHOT` that replaces a message also replaces its record, because a different producer can make the new fill.
- The thread shows the record in one line under the parts, in the new guardrail part `producer`. The line is text in the message article, so a screen reader reads it with the message.
- The line gives the record of the parts that show. While a pending action or an open confirm step holds a part, a newer snapshot does not change the line. The newer record shows with the newer parts. If not, a person could confirm the action of one producer under the record of a different producer. The rule also applies to a snapshot with the same action fill and a new record. An idle action element of that snapshot gets the new envelope, and the thread calls `bind` again, so the binding of the application can use the record.
- The record and its rules become stable items of the envelope group. The part `producer` of `mu-thread` becomes a stable declared part.

The application owns the truth of the record, as it owns the actor. The kit does not check a model, a content version or a lock.

## Checks

Write these expected results before the implementation runs:

| Input | Expected result |
|---|---|
| An agent message with a full producer record | The envelope with the record |
| An agent message with no producer record | The envelope, as in release 1.1.0 |
| A record with an unknown key, and a `model` with an unknown key | The envelope with the record, with no unknown key |
| A record with a value of 81 characters | A refused envelope with the error of the path of the value |
| A record with no `label` | A refused envelope with `producer.label: a required field is missing` |
| A `reason` with no `fallback` | A refused envelope with `producer.reason: must have fallback true` |
| A record on a message of a person | A refused envelope with `producer: must be on an agent message` |
| A refused envelope from the history with a record | The refused envelope with no record |
| A text start with a record in a stream | A partial message with the record. The later text events keep it |
| A text start with a record that is not valid | A refused message |
| A snapshot that replaces a message with a record of a different producer | The new message with the new record |
| A snapshot that replaces a message with a record that is not valid | The old message, and one stream error |
| A thread message with a record | One line `Producer: ...` under the parts, in the part `producer` |
| A snapshot with a different record while an action is pending or its confirm step is open | The line keeps the old record. The new record shows with the new parts, after the receipt or after the step closes |
| A snapshot with the same action fill and a different record while the action is pending or its confirm step is open | The element and the line keep the old envelope and the old record until the action ends |
| A snapshot with the same action fill and a different record while the action is idle | The thread calls `bind` with the new envelope. The next request uses the new binding and the new envelope |
