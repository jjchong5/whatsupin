# whatsupin

What's on in your city, from the terminal. Listings come from [What's Up In](https://whatsupin.ai), free local event
calendars for cities in the US and abroad. No key, no account, no dependencies. Needs Node 18.3 or newer.

```sh
npx whatsupin boston --weekend     # try it without installing
npm install -g whatsupin            # or install it

whatsupin boston --weekend --free
whatsupin sf comedy --near "Dolores Park" --tomorrow
whatsupin new york jazz --from 2027-01-08 --to 2027-01-10
whatsupin find "Josh Johnson"          # where someone is playing, in every city
whatsupin cities
whatsupin --help
```

Add `--json` for scripts and AI agents. Every event has a link to its original listing: check it before you go, since
listings can be missing, late or wrong.

Each search sends your words and filters to whatsupin.ai's MCP server, which also sees your IP address, as any website
does. We don't store your words or address; we keep daily counts (which tool, which city, the company that runs your
network). The tool sends nothing else and stores nothing on your computer. [Privacy](https://whatsupin.ai/privacy/).

Use it to answer your own question, credit What's Up In and keep each event's link. Bulk copying needs written
permission: [terms](https://whatsupin.ai/terms/#data). Limit: 30 searches a minute.
