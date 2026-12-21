# Chizu · A personal travel atlas

[한국어](README.md) · [日本語](README.ja.md) · **English**

[Open Chizu](https://chizu-gilt.vercel.app)

Mark places you have visited in Korea and Japan, keep a travel journal and see which areas you have yet to explore. No account is required.

## Getting started

Use the globe in the header to choose **한국어, 日本語 or English**. Chizu starts with your browser language and remembers your choice. The map country and interface language are independent. Your own writing stays in its original language.

- **Map** lets you select a region and add an entry. A title is optional. Search for Shibuya, 渋谷区 or 시부야 to find the same district. Use the arrow keys to move through results and Enter to select.
- **Select multiple** records several places in the same province or prefecture. The date starts as unknown. Review matching entries before adding duplicates. You can undo the batch immediately after saving.
- **Journal** searches titles, notes, place names and addresses. Filter by month, category and visit type, then show the results on the map.
- **Collection** tracks the places you have explored. Each area shows its highest-priority type, with overnight stays first, followed by visits and passes. Passing through alone does not count toward progress.

## Your data

Entries stay in this browser. Each browser profile, host and port has separate storage. Devices do not sync automatically.

Use **More** to export a backup before clearing browser data or moving to a new device. The plain-text JSON file includes addresses and notes. Keep it private. Imports accept version 1 files of up to 32 MiB and 50,000 entries. You can review conflicts before replacing anything. Identical entries are skipped and unresolved places appear for review.

Chizu can read the previous ChizuDB on the same origin and browser without changing it. Photos and coordinates are excluded. Once the offline cache is ready, both national maps and previously loaded detail maps are available offline. You can still use the place list for uncached areas.

## Development

Use Node.js 22.18 or later with pnpm 10.28.0. On a Mac with these tools installed, double-click `Chizu.command` to start the local preview.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

```sh
pnpm test
pnpm lint
pnpm build
pnpm preview --host 127.0.0.1 --port 4173 --strictPort
```

Chizu uses React, TypeScript, Vite, D3 Geo, Dexie and IndexedDB. Serve the production build in `dist/` at the site root over HTTPS or localhost to test the PWA.

## Maps

Chizu processes the [original map files](https://github.com/dolceto/Chizu/tree/7d61eadc76ce874d2cb7583934abf7f7a50833b5/public/data/geojson). Korean boundaries date to 2018, with selected names updated. Japan uses Simplemaps prefectures and N03 municipalities. Boundaries may differ from current administrative divisions.

The build generates 66 map files covering 17 Korean provinces and metropolitan areas with 250 subregions, and 47 Japanese prefectures with 1,902 subregions. Four unassigned Japanese areas without codes are excluded.
