# What's Up In: tools for finding local events

[What's Up In](https://whatsupin.ai) keeps a free event calendar for each city it covers, in the US and abroad. Every
event links to its original listing. This repo holds three ways to use it from a terminal or an AI agent. All are free,
with no key and no account.

## Claude Code plugin

```
/plugin marketplace add jjchong5/whatsupin
/plugin install whatsupin@whatsupin
```

Then ask "what's on in Boston this weekend that's free?" or "where is Khruangbin playing?". The plugin adds our MCP
server and a short [skill](skills/whatsupin-events/SKILL.md) that tells Claude when and how to use it.

## Any other agent

- **MCP server:** `https://whatsupin.ai/mcp` (Streamable HTTP, no sign-in). [Setup for Claude, ChatGPT and others](https://whatsupin.ai/agents/).
- **Skill:** copy [`skills/whatsupin-events`](skills/whatsupin-events) into your agent's skills folder.
- **HTTP API:** `curl "https://whatsupin.ai/api/find?city=boston&q=jazz&free=1"`. [Guide](https://whatsupin.ai/developers/#api), [OpenAPI spec](https://whatsupin.ai/openapi.json).

## Command-line tool

Needs Node.js 18.3 or newer.

```sh
npm install -g https://whatsupin.ai/cli/whatsupin.tgz

whatsupin boston --weekend --free
whatsupin sf comedy --near "Dolores Park" --tomorrow
whatsupin find "Josh Johnson"
```

It is one file with no dependencies: [`cli/whatsupin.mjs`](cli/whatsupin.mjs). More in [its README](cli/README.md).

## Using the listings

Use them to answer your own question, credit What's Up In and keep each event's link. Listings can be missing, late or
wrong, so check the original before you go. Bulk copying needs written permission: [terms](https://whatsupin.ai/terms/#data). What we log: [privacy policy](https://whatsupin.ai/privacy/).

The code here is MIT licensed. The event listings are not covered by that license.

Problems or ideas: open an issue, or write to admin@whatsupin.ai. This repo is generated from our main one, so we apply
accepted changes there.
