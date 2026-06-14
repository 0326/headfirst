#!/usr/bin/env node
// Export the open-data dumps into ./mirror/ for publishing as a Hugging Face
// Dataset / Space (the product plan's "HF Dataset/Space mirror"). Pulls the live
// /data/*.json endpoints and writes them with a dated manifest.
//
//   BASE_URL=https://headfirst.tech node scripts/export-mirror.mjs
//
// Defaults to the local dev server. CC-BY-4.0.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:5173";
const OUT = join(process.cwd(), "mirror");

async function main() {
	await mkdir(OUT, { recursive: true });
	const index = await fetchJson(`${BASE_URL}/data/index.json`);
	const manifest = { generatedAt: new Date().toISOString(), license: "CC-BY-4.0", files: [] };

	for (const dump of index.dumps) {
		const data = await fetchJson(dump.url);
		const file = `${dump.name}.json`;
		await writeFile(join(OUT, file), JSON.stringify(data, null, 2));
		manifest.files.push({ name: dump.name, file, count: data.count ?? null });
		console.log(`wrote mirror/${file} (${data.count ?? "?"} rows)`);
	}

	await writeFile(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
	console.log(`wrote mirror/manifest.json — ${manifest.files.length} dumps`);
}

async function fetchJson(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url} -> ${res.status}`);
	return res.json();
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
