# Atlas intents gate the planner stages

`AtlasPlanner` classifies each turn first (`AiProvider.classify`, prompt `atlas/prompts/intent.txt`)
and picks the planning stage from that intent (`stageFor`). The stage decides which policy the
model sees and which steps `allowed` and `onProposal` accept.

## Why the classifier, not the planner, owns these cases

- `MOVE_ACTIVITY` runs the move stages, whose policy describes only moving days and whose
  validation rejects any proposal other than `moveActivities`. A removal classified there cannot
  succeed: the planner answers that it can only move activities. Removing, cancelling, or deleting
  an activity is therefore `GENERAL`, even right after a move or a pending move question, and
  `MOVE_ACTIVITY` covers only transfers and answers that pick a move's target or day.
- `DESTINATION_INFO` forces a web search before anything else. Asking for help choosing a
  destination that is not set yet is `GENERAL`, so a plain clarifying question needs no search.

## A proposal can carry an answer

The classifier also returns `extraQuestion`: the message asks something the requested change alone
does not answer. Only a turn that ends in a proposal with that flag runs an extra `REPLY`
(`AtlasChat.followUp`, prompt `reply-proposal.txt`), streamed before the proposal's fixed review
text. Running it on every proposal would add a model call to each change request; dropping the
flag leaves the question unanswered, since a proposal's text is fixed. The live scenario
`mixed_move_question` covers it.

## What breaks if this changes

Widening `MOVE_ACTIVITY` or `DESTINATION_INFO` in `intent.txt` reintroduces these dead ends, and
the planner prompts cannot compensate: `intent.txt` reaches only the classify call. The live
scenarios `chain_move_then_remove`, `chain_question_then_remove`, `chain_move_question_then_remove`,
and `dashboard_choose_destination` cover both cases; a change to `intent.txt` needs them in five
independent runs ([../guidelines/quality.md](../guidelines/quality.md#atlas-live-evaluation)).
