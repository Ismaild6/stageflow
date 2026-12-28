# Stageflow

A shared run-of-show board for event production teams. Claude prepares the event cues using the customer's own Claude subscription. Stageflow publishes the schedule, lets people edit it and tracks completed cues. The app makes no AI API calls.

## Run locally

Requires Node.js 20 or later. No package installation is needed.

    npm start

Open http://localhost:3000. Run `npm test` to verify the MCP and board workflows.

## Connect Claude

The MCP endpoint is `/mcp` on the deployed app's HTTPS address. Add that endpoint as a custom connector in Claude, then enable it in the conversation. A local address is useful for development but is not reachable by Claude's remote connector.

Available actions

- `create_board` publishes a board with a title, venue and cues.
- `list_boards` returns published boards and their links.
- `get_board` returns one board by ID.
- `update_board` replaces the details and cues of an existing board.

Claude discovers these actions through the MCP endpoint. When a customer asks Claude to publish a schedule, Claude supplies the title, venue and cue details to `create_board`. Stageflow saves the board and returns its link. The customer can then open and edit it in the browser. Claude can also retrieve and update an existing board through the same connector.

Example request

> Create a run-of-show board for the Acme product launch at Hall A. Include guest arrival at 09:00, opening remarks at 09:15, a product demo at 09:25 and Q&A at 09:45. Assign an owner and a short note to each cue. Publish it in Stageflow and give me the board link.

Open the link and select Edit board. Change a cue owner or time and save. Mark a cue done to update the shared board. Open the same link in another tab to see changes refresh.

## Host

Deploy this directory to a Node.js hosting service with an HTTPS public URL and persistent storage. Set the start command to `npm start`. The service supplies `PORT`. Set `PUBLIC_URL` to the public HTTPS origin and `DATA_FILE` to a file on the persistent volume, such as `/data/boards.json`. Use a single instance with this file-based version. After deployment, connect Claude to the public URL ending in `/mcp` and run the example above.

This first version shares boards and editing across all visitors. Use sample event information for the assignment demo. Hosting and Claude connector setup require access to your own accounts.

## Scope

The first version covers cue creation, editing, completion and shared viewing. It has no billing, accounts or AI API calls. Data is stored in a JSON file and survives restarts when the file is on persistent storage.
