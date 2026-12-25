#!/usr/bin/env node
import { UserError } from '../src/options.js';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`website-to-video needs Node.js 22.12 or newer, and this is ${process.version}. Get it at https://nodejs.org`);
  process.exit(1);
}

try {
  const { main } = await import('../src/cli.js');
  await main(process.argv.slice(2));
  process.exit(0);
} catch (error) {
  // Ctrl+C or Ctrl+D at a question.
  if (error?.name === 'AbortError') process.exit(130);
  if (error instanceof UserError) {
    console.error(`\n${error.message}`);
  } else {
    console.error(`\nSomething went wrong. If it happens again, please open an issue:\nhttps://github.com/rever273/website-to-video/issues\n\n${error.stack}`);
  }
  process.exit(1);
}
