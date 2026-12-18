# What's Up In: tools for finding local events

[What's Up In](https://whatsupin.ai) keeps a free event calendar for each city it covers, in the US and abroad. Every
event links to its original listing. This repo holds three ways to use it from a terminal or an AI agent. All are free,
with no key and no account.

## Claude Code plugin

```
/plugin marketplace add jjchong5/whatsupin
/plugin install whatsupin@whatsupin
```

The plugin adds two things: our MCP server, `https://whatsupin.ai/mcp`, and a short
[skill](skills/whatsupin-events/SKILL.md) that tells Claude when and how to use it. It has no hooks, runs no program on
your computer and installs nothing else. The command-line tool in `cli/` is separate; the plugin doesn't use it.

Try asking:

- "What's free in Boston this weekend?"
- "Comedy shows near Dolores Park in San Francisco tomorrow night"
- "Where is Josh Johnson playing next?"
- "AI conferences in the next three months, in any city"

### What it sends, and what we keep

- **Searches** go to whatsupin.ai: the words, city, dates, and any neighborhood or place you asked about. We answer from
  our public listings and don't store your search words or tie them to you. We keep daily counts: which tool, which city,
  which filters were set (not what was typed), and the company that runs the network the request came from (such as
  "Comcast"). Never your IP address.
- **Reports and suggestions** (`report_listing_problem`, `suggest_missing_event`) store what is sent, so we can check it,
  with a daily code that limits repeat reports: a keyed hash of the day and your network address that can't be turned
  back into the address, erased once that day is over. They change no listing by themselves. The skill tells Claude to use them only when you ask or agree.
- There is no sign-in, and the plugin doesn't read your files or your chat history. Full details: [privacy policy](https://whatsupin.ai/privacy/).

### If something goes wrong

- **No What's Up In tools in Claude:** open `/mcp` (Claude Code) or the plugin's Connectors section (claude.ai) and connect `whatsupin`.
- **"Too many requests":** each client gets 30 calls a minute. Wait a minute and ask again.
- **A city isn't found:** ask "which cities does What's Up In cover?".
- **A listing is wrong:** ask Claude to report it, or write to us.

## Any other agent

- **MCP server:** `https://whatsupin.ai/mcp` (Streamable HTTP, no sign-in). [Setup for Claude, ChatGPT and others](https://whatsupin.ai/agents/).
- **Skill:** copy [`skills/whatsupin-events`](skills/whatsupin-events) into your agent's skills folder.
- **HTTP API:** `curl "https://whatsupin.ai/api/find?city=boston&q=jazz&free=1"`. [Guide](https://whatsupin.ai/developers/#api), [OpenAPI spec](https://whatsupin.ai/openapi.json).

## Command-line tool

Needs Node.js 18.3 or newer.

```sh
npx whatsupin boston --weekend     # try it without installing
npm install -g whatsupin            # or install it

whatsupin boston --weekend --free
whatsupin sf comedy --near "Dolores Park" --tomorrow
whatsupin find "Josh Johnson"
```

It is one file with no dependencies: [`cli/whatsupin.mjs`](cli/whatsupin.mjs). More in [its README](cli/README.md).

## Using the listings

Use them to answer your own question, credit What's Up In and keep each event's link. Listings can be missing, late or
wrong, so check the original before you go. Bulk copying needs written permission: [terms](https://whatsupin.ai/terms/#data). What we log: [privacy policy](https://whatsupin.ai/privacy/).

The code here is MIT licensed. The event listings are not covered by that license.

Problems or ideas: open an issue, or write to admin@whatsupin.ai. Security problems: [SECURITY.md](SECURITY.md). This repo is generated from our main one, so we apply
accepted changes there.
