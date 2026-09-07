import { parseFeed } from '../lib/rss.ts';
let xml = '';
for await (const chunk of process.stdin) xml += chunk;
process.stdout.write(JSON.stringify(parseFeed(xml, process.argv[2])));
