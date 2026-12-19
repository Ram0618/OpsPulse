const { probe } = require('../src/services/probe');

const urls = [
  'https://example.com',
  'https://httpbingo.org/status/200',
  'https://httpbingo.org/status/503',
  'https://httpbingo.org/status/404',
  'https://httpbingo.org/delay/3',
];

async function main() {
  for (const url of urls) {
    const observation = await probe(url);
    console.log(JSON.stringify({ url, ...observation }));
  }
}

main().catch(() => {
  console.error('Could not complete the public probe diagnostics.');
  process.exitCode = 1;
});
