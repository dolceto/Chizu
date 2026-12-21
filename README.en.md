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
2. Choose whether you visited, stayed overnight or passed through, then save. Pick **Unknown date** for a trip you can’t quite date. Titles and notes can wait.
3. Explored several neighborhoods in one day? Use **Select multiple** to record them together. Chizu flags entries with the same place, date and visit type for review.

## Already have a route file?

Open **More**, choose **Import coordinates** and select a CSV or GeoJSON file. Chizu groups points by area. Pick the places you actually visited, choose a date and visit type, then save. Points on shared or overlapping boundaries are excluded.

[Try the sample CSV](https://chizu-gilt.vercel.app/sample.csv). Each file can contain up to 100,000 points and 10 MiB of data. Chizu processes the file in your browser without uploading or storing the original coordinates.

## Where did we have those noodles?

Search for “noodles” in your **Journal**. Chizu checks titles, notes, place names and addresses. Show your results on the map to highlight just the places that match.

For ideas on where to go next, open **Collection** and look for places with no entries. A yellow tile with a dot means you visited. An orange tile with a moon marks an overnight stay. Stripes mark places you passed through, which don’t count toward your visited total.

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

Korean boundaries date to 2018. Maps of both countries may differ from current administrative boundaries.

---

[Engineering notes and verification guide (Korean)](docs/DEVELOPMENT.md)
