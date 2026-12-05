# Wailing Tree

A phone tree that checks itself. Enter your group's roster, and Wailing Tree builds the shallowest call tree where nobody has more than k calls to make, gives every caller a backup, prints a wallet card for each member, and runs drills to show who gets missed when people do not pick up.

**Live app:** https://amala-bharadwaj.github.io/wailing-tree/ (nothing to install, roster data never leaves your browser)

![A drill where Riley does not answer and the backup reaches Riley's list](docs/screens/drill.png)

## Why

Before group chats, schools, scout troops, churches and offices passed urgent news down a phone tree: the coordinator calls three people, each of them calls three more, and so on. Phone trees still matter for groups where some members have no smartphone or reliable data, and for the moments when apps fail: power cuts, storms, school closures.

They are drawn by hand. Nobody checks how deep the tree is, who has too many calls, or what happens when one person does not answer. In a hand-drawn tree, everyone below a missed call silently never hears the message.

## What it does

1. **Roster.** Type members in, paste CSV, or load the fictional demo roster (24 people, 555-01xx numbers, four who cannot make calls). Saved to localStorage; import and export as JSON.
2. **Tree.** Builds the call tree for a fan-out k from 2 to 6. Members who cannot call are always leaves, and the depth is the minimum possible.
3. **Backups.** Every caller gets a backup who can call, is not the caller, and is outside the caller's own branch, so a single missed call never cuts anyone off.
4. **Drill.** Simulates a call-out with a no-answer rate, call length and seed. Each wave of calls is drawn as lightning on a dark storm background: reached members light volt green, members reached through a backup light ice blue, and missed members turn flare red with a dashed outline and a "missed" tag, with total time and the missed list.
5. **Print.** One card per member: who calls you, who you call with their numbers, who covers if someone does not answer, and the confirmation call back to the coordinator. Prints black on white.

## Correctness

The core (`src/core`) is pure TypeScript with property-based tests in fast-check. The properties checked on random rosters of 1 to 80 people include:

- every member appears in the tree exactly once
- no caller has more than k callees, and non-callers are leaves
- when everyone can call, the depth is the minimum d with 1 + k + ... + k^d >= n
- every caller's backup can call and sits outside the caller's subtree
- removing any one non-root member still leaves everyone else reached
- CSV and JSON round-trip exactly, including commas, quotes, newlines and non-ASCII names
- drills: with no-answer rate 0 everyone is reached in depth x call length; with rate 1 only the coordinator is; the same seed gives the same result; a higher no-answer rate never raises the average share reached

Property tests found three problems during the build (a CSV parser that broke on newlines, rosters with too few callers to fit, and a drill that reached people nobody called), each pinned as a regression test in `src/core/__regressions__/`. They are described in `docs/KIRO_LOG.md`.

## How it was built with Kiro

- **Steering** (`.kiro/steering/`): product, tech and structure docs always loaded; the call tree rules and UI rules loaded only for matching files.
- **Specs** (`.kiro/specs/`): three Requirements-First specs, `call-tree-core`, `drill-simulation` and `wailing-ui`, each with EARS requirements, a design with correctness properties, and tasks. Kiro implemented each spec's tasks in Kiro CLI headless mode.
- **Property-based testing:** every invariant in the call tree rules became an acceptance criterion and then a fast-check property.
- **Custom agent** (`.kiro/agents/spec-auditor.json`): a read-only agent that checks every acceptance criterion against the code and tests. Its report is `docs/SPEC_AUDIT.md`; Kiro then fixed its top two findings.
- **Hooks and MCP** (`.kiro/hooks/`, `.kiro/settings/mcp.json`): test-on-save, regression capture, build log and UI rule hooks, plus Playwright and fetch MCP servers, are configured for the IDE. The headless CLI runs did not trigger them.

## Run it

```sh
npm install
npm run dev      # local app
npm test         # all tests, including property tests
npm run build    # static site in dist/
```

## Limitations

- It never places calls or sends texts. It plans and rehearses the call-out; people still make the calls.
- The coordinator has no backup. If the coordinator cannot start the call-out, a second coordinator has to.
- Drills treat each no-answer as independent. Real outages are correlated (a whole street loses power).

## Credits

React, Vite, Vitest and fast-check. Built with Kiro. Claude Code (Anthropic) helped with setup, layout fixes and deployment.

## License

MIT
