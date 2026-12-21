<p align="center"><a href="README.md">한국어</a> · <a href="README.ja.md">日本語</a> · <strong>English</strong></p>

<p align="center"><img src="public/icon-192.png" width="72" alt=""></p>
<h1 align="center">Chizu</h1>
<p align="center"><strong>Color the places you’ve been. Keep a line about the day.</strong></p>
<p align="center">Build a personal map of your travels in Korea and Japan, one neighborhood at a time.</p>
<p align="center"><a href="https://chizu-gilt.vercel.app"><strong>Start my travel map</strong></a></p>

| Map | Journal | Collection |
|:---:|:---:|:---:|
| ![A visit to Jung-gu in Seoul](docs/images/map-en.png) | ![Travel notes grouped by month](docs/images/journal-en.png) | ![Progress across the 25 districts of Seoul](docs/images/collection-en.png) |

*The screenshots show sample trips. Your map starts empty.*

## Save your first trip

1. Choose **Korea** or **Japan**. Tap a place on the map or search by name. Try `Shibuya`, `渋谷区` or `시부야` to find the same district.
2. For a visit today, select the place and tap **Save**. Choose **Stay** for an overnight trip, **Lived** for a place you’ve called home, or **Pass** for somewhere you passed through. Tap the date to pick an earlier day or **Unknown date**.
3. Explored several neighborhoods in one day? Use **Select multiple** to record them together. Chizu flags entries with the same place, date and visit type for review.

Tap **Notes** to add a title, notes, a category or an address while keeping the selected date and type. If the same entry already exists, tap **View entry** to see it. You can **Undo** a quick save from the confirmation message.

## Already have a route file?

Open **More**, choose **Import coordinates** and select a CSV or GeoJSON file. Chizu groups points by area. Pick the places you actually visited, choose a date and visit type, then save. Points on shared or overlapping boundaries are excluded.

[Try the sample CSV](https://chizu-gilt.vercel.app/sample.csv). Each file can contain up to 100,000 points and 10 MiB of data. Chizu processes the file in your browser without uploading or storing the original coordinates.

### How long does it take to process 100,000 points?

Chizu uses **Rust + WebAssembly (WASM)** in your browser to group duplicate coordinates and identify the area each point falls in. It automatically switches to TypeScript if WASM fails to load or initialize.

| CSV with 100,000 points | Previous TypeScript engine | Rust + WASM | Time saved |
|---|---:|---:|---:|
| Greater Seoul | 226.10 ms | 168.15 ms | **25.6%** |
| Greater Tokyo | 474.15 ms | 360.45 ms | **24.0%** |

We tested synthetic CSV files locally in Chrome 159 on an Apple M5. Each time is the median of eight runs after two warm-ups per engine. Timing covers file reading through grouping by area and excludes rendering and saving. With 1,000 points around Tokyo, WASM took 6.90 ms longer.

[Results by file size and reproduction steps (Korean)](docs/benchmarks/README.md) · [Raw Chrome measurements](docs/benchmarks/chrome.json)

## Where did we have those noodles?

Search for “noodles” in your **Journal**. Chizu checks titles, notes, place names and addresses. Show your results on the map to highlight just the places that match.

For ideas on where to go next, open **Collection** and look for places with no entries. A yellow tile with a dot means you visited. An orange tile with a moon marks an overnight stay. A mint tile with a house shows where you lived. Stripes mark places you passed through, which don’t count toward your visited total.

## Frequently asked questions

**Do I need an account?**

You can start right away. Your entries stay in the browser you’re using. They don’t sync automatically across devices.

**How do I take my journal to a new device?**

Open **More**, create a backup, then restore the file on your new device. Back up before clearing browser data, too. Keep the file private because it includes your notes and addresses.

**Can I bring back entries from the previous Chizu?**

Open the same site in your original browser and look for previous Chizu entries under **More**. Review them before importing and assign any places Chizu couldn’t identify.

**Can I use the map offline?**

Open the app and the maps you’ll need while online. Saved maps will be available offline. You can still add entries from the place list for areas you haven’t loaded.

**Can I switch languages without changing countries?**

Use the globe at the top to choose 한국어, 日本語 or English. Your selected country and original writing stay as they are.

**What happens to entries when district boundaries change?**

Entries move automatically when an area merges or changes its parent region. Five former areas were split across districts, including Jung-gu and Seo-gu in Incheon, Bucheon, Hwaseong and Kita Ward in Hamamatsu. Go to **More** and open **Review unknown places** to pick the right district. Your dates and notes stay intact.

The [Korean map](https://github.com/vuski/admdongkor/tree/3bc00489b76696db864bdbea4b19985cdfa8b403/ver20261001) covers 16 first-level regions and 256 local areas as of October 1, 2026. The [Japanese map](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html) covers 47 prefectures and 1,898 local areas as of January 1, 2026. Later boundary changes may not appear yet.

---

[Engineering notes and verification guide (Korean)](docs/DEVELOPMENT.md)
