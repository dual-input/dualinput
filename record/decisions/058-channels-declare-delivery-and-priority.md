# 058: A channel declares only its delivery and priority, and acknowledgments leave the heartbeat

A channel between cores is a number, a message type, a delivery, and a priority, and nothing about who sends or receives it.
The cockpit stream is the one ordered stream of cockpit changes between cores, and a message that has to keep that order is a kind of message on it, not a channel of its own.
The heartbeat, a packet each link carries once a second, holds only the exchange that measures how far apart two PCs' clocks are.
Each core sends its vector clock, which says what it has applied, once a second on a channel of its own.
This changes [decision 035](035-channels-declare-how-they-travel.md)'s declarations, and where decisions [037](037-while-a-link-is-lost.md), [042](042-vector-clock-records-what-applied.md), and [044](044-table-of-roles.md) put the acknowledgment.
Decided by the user on 2026-10-14 and 2026-10-16, in nodes 5.1, 6.4, and 6.7 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from the tentative decisions on [channels](../areas/architecture/decisions.md#a-channel-declares-its-delivery-and-priority-and-the-heartbeat-carries-only-the-clock-exchange), [cockpit stream kinds](../areas/architecture/decisions.md#a-feature-whose-messages-keep-the-cockpits-order-registers-cockpit-stream-kinds-not-a-channel), and [session keys](../areas/architecture/decisions.md#a-session-key-is-written-by-a-member-anyone-or-the-pf-alone-and-every-write-is-a-request-the-session-crate-decides).

## Context

Decision 035 had each channel declare who sends and receives it, its delivery, its priority, and whether it joins the cockpit's shared order.
Writing the network's units showed which of those the network can act on.
The network sits below the session, so it can't evaluate "the flying machine", and a channel that joined the cockpit's order rode the cockpit stream anyway, tagged twice.

## Options

For who sends and receives:

1. **Declared on the channel, and checked by the network.**
   The network would need to know the session's roles.
2. **Named at each send, and checked by the handler that receives.**

For a message in the cockpit's order:

1. **A channel that declares it joins the order.**
2. **A kind on the cockpit stream,** which the replay, the pacing, and a change of control already reach.

For the acknowledgment:

1. **On the heartbeat.**
   The network's heartbeat would carry something only the cockpit stream understands.
2. **On a channel of the cockpit stream's own,** at up to one more packet a second, about 58 bytes of headers ([network log][n22]).

## Decision

The last option in each group.
Each puts a fact with the code that knows it.

## What it commits us to

- A send names its receivers, the whole crew or one member, and the receiving handler drops a message from someone who may not send it.
- A delivery is one of three: every message in order, on a stream; or, in one-off packets that are never resent, the newest for each key, or a short queue with a deadline.
- A session key, a named value every core in the session holds a copy of, declares who writes it: each member their own, any member, or the pilot flying alone.
- A late acknowledgment only keeps messages in memory a moment longer, so the vector clocks go out last of the one-off packets.
- The rest of decision 035 stands: the cockpit stream alone is replayed, the session channel carries the newest value of each key, and every message between cores is postcard.

[n22]: ../areas/network/log.md#2026-10-10-postcard-packs-every-v1-message-smallest-but-one-and-which-fields-a-message-carries-changes-its-size-more-than-the-format-does
