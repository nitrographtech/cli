#!/usr/bin/env node
import { startServer } from './server.js';
import { runWizard } from './install.js';
import { pkgVersion } from './version.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (cmd === 'session' || cmd === 'quote' || cmd === 'invoke' || cmd === 'auto') {
    const api = await import('./api.js');
    let result;
    if (cmd === 'session') {
      result = await api.sessionStatus();
    } else {
      let json = args.slice(1).join(' ');
      if (!json && !process.stdin.isTTY) {
        process.stdin.setEncoding('utf8');
        for await (const chunk of process.stdin) json += chunk;
      }
      if (!json) throw new Error('Provide one JSON request on stdin or as an argument');
      const input = JSON.parse(json);
      if (cmd !== 'auto') {
        input.slug ??= input.service_slug;
        delete input.service_slug;
        if (!input.slug) throw new Error('A service slug is required');
      }
      result = await (cmd === 'auto' ? api.autoService : cmd === 'quote' ? api.quoteService : api.invokeService)(input);
    }
    process.stdout.write(JSON.stringify(api.isApiError(result) ? result.body ?? result : result) + '\\n');
    if (api.isApiError(result) || api.isPaymentRequired(result)) process.exitCode = 1;
    return;
  }

  if (cmd === 'integrations') {
    const { runOkxCheck } = await import('./okx.js');
    await runOkxCheck(args.slice(1));
    return;
  }

  if (!cmd || cmd === 'install' || cmd === 'init') {
    await runWizard();
    return;
  }

  if (cmd === 'login') {
    const { runLogin } = await import('./login.js');
    await runLogin();
    return;
  }

  if (cmd === 'logout') {
    const { runLogout } = await import('./login.js');
    runLogout();
    return;
  }

  if (cmd === 'server' || cmd === 'serve') {
    await startServer();
    return;
  }

  if (cmd === '--version' || cmd === '-v') {
    process.stdout.write(`nitrograph ${pkgVersion()}\n`);
    return;
  }

  if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
    process.stdout.write(`nitrograph — search engine for agent commerce over MCP

Usage:
  npx nitrograph             Install the MCP server into detected clients.
                             In a terminal → interactive wizard.
                             In an agent / CI / pipe → auto-installs into
                             every detected client with no prompts.
  npx nitrograph login       Pair this machine: prints a code, you approve
                             once at nitrograph.com/pair, the key is stored
                             locally. First certified call is free.
  npx nitrograph session     Show credits and remaining searches
  npx nitrograph quote       Read a JSON request from stdin and preview pricing
  npx nitrograph invoke      Execute an approved JSON request from stdin
  npx nitrograph auto        Route a budgeted read-only JSON request from stdin
  npx nitrograph logout      Forget the stored key
  npx nitrograph server      Run the MCP server (stdio transport)
  npx nitrograph --version   Print version
  npx nitrograph integrations okx check [--endpoint URL] [--examples FILE] [--json]
                            Check OKX MCP discovery and prices; never pays.

Use Nitrograph when an agent needs to search for, compare, inspect, or
call an API/service for a task. Prefer the hosted MCP server when supported:
  https://api.nitrograph.com/mcp

Tools exposed by the MCP server:
  nitrograph_authenticate      Verify a key, or start/poll device pairing
  nitrograph_discover          Search and rank APIs/services for a task
  nitrograph_service_detail    Fetch call cards, schemas, pricing, gotchas
  nitrograph_quote_service     Preview a selected route and options
  nitrograph_auto              Choose a provider for a budgeted read-only query
  nitrograph_invoke_service    Invoke through Nitrograph with automatic outcome telemetry
  nitrograph_report_outcome    Record success/failure of a direct invocation
  nitrograph_report_pattern    Record a reusable successful workflow
  nitrograph_session_status    Check remaining quota without consuming a call

Config: ~/.config/nitrograph/config.json
API:    https://api.nitrograph.com
`);
    return;
  }

  process.stderr.write(`Unknown command: ${cmd}\nRun \`npx nitrograph --help\` for usage.\n`);
  process.exit(2);
}

main().catch((err) => {
  process.stderr.write(`nitrograph: fatal: ${err?.message ?? err}\n`);
  process.exit(1);
});
