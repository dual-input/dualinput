# 056: The banner's panel stays open through each flight of a session, and its page shows and hides what's on it

The EFB app's code opens the banner's panel in each flight of a session and closes it when the session ends or the core quits, and between those the panel stays open, with the banner's page showing notifications as they come.
This changes [decision 012](012-efb-app-opens-banner-panel.md), whose EFB app opened the panel when there was something to show and closed it after.
Decided by the user on 2026-10-18, in the design review after node 6 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#the-banner-stays-open-through-a-sessions-flights-and-shows-or-hides-its-own-content-and-the-efb-apps-code-opens-it-in-each-flight).

## Context

The banner is a see-through in-game panel.
The toolbar opens it when code in its own page or the EFB's asks, and not when a cockpit page does (measured on MSFS 2024, 2026-10-04, [interface log](../areas/interface/log.md#2026-10-04-an-in-game-panel-of-ours-takes-clicks-and-opens-from-code-in-the-toolbars-and-the-efbs-pages-but-not-in-a-cockpit-page)).
Under decision 012, the core said whether the session had something to show, and each change of that opened or closed the panel.

## Options

1. **Open and close the panel as the core says whether there's something to show,** as decision 012 had it.
   Each opening loads the page again, and the core carries a state, whether the banner should be open, that only a screen needs.
2. **Keep the panel open through the flight, and let its page show and hide its own content.**
   An empty panel sits open over the cockpit, see-through.

## Decision

Option 2.
A panel of ours left open showed and hid its elements without the panel being toggled (same entry), and when a notification shows is a decision for the screen, not for the core's protocol.

## What it commits us to

- The EFB app's code asks the toolbar again every 3s until the core says a banner page has connected, since a call can go unheard.
- A pilot who closes the banner from its toolbar button keeps it closed until the next flight.
- The core says which banner page is connected, and never whether the banner should be open.
- Decision 012 stands otherwise: the EFB app's code opens the panel, and Dual Input ships no script in the toolbar's document.
