# Real live vehicle positions for a followed train (and later buses)

Research date: 2026-12-21. Read-only research, no repo code touched. Everything marked "verified" was fetched/decoded
during this session (sample snippets below were real responses); anything else is marked as unverified/from docs.
Scratch data lives in `/tmp/lvp` (not in the repo).

## 0. TL;DR

- **imtakt does NOT have real GPS positions for most vehicles.** Its API doc says vehicles are "placed by the engine
  (timetable, live delays, the motion of its class)". Positions are modelled = schedule + GTFS-RT TripUpdates delays,
  exactly what Alpi Maps already does by interpolation. It looks better because it covers 25k vehicles in DE alone,
  uses OSM track geometry, and buses are included.
- **Transitous/MOTIS has no real position at all** (today). `/api/v6/map/trips` returns trip *segments* (polyline +
  scheduled/real-time departure/arrival); the Transitous map UI itself estimates the marker. Transitous explicitly
  does not consume GTFS-RT VehiclePositions ("Transitous can handle the first two so far"). Upstream issue
  motis-project/motis#1731 (opened 2026-12-09, backlog) asks to return the last reported position in `/trip`;
  maintainers are lukewarm and suggest a minimal Nigiri patch. Do not wait for it.
- **Real GPS exists only per region**, as GTFS-RT VehiclePositions or bespoke APIs. Verified working without a key:
  Finland (digitraffic trains + HSL), Norway (Entur, trains included), Spain Renfe Cercanias, Netherlands (OpenOV,
  buses/trams only, no NS trains), US Amtrak (unofficial amtraker), Canada VIA Rail (unofficial).
- **Honest gaps (verified): France SNCF, Germany, Switzerland have NO open vehicle positions.** SNCF GTFS-RT feed =
  1386 trip_updates, 0 vehicles; gtfs.de realtime = 112,734 trip_updates, 0 vehicles; Swiss platform says positions are
  "nicht zur Verfügung". UK rail: no GPS feed exists in open data either (TRUST/Darwin only). Italy: last-seen station
  only.
- **Recommendation:** one `VehiclePositionProvider` interface, resolved per followed trip from the MOTIS
  `tripId` (which embeds feed tag + original trip id). Real-GPS adapters where available, keep today's interpolation as
  a clearly labelled "estimated" fallback. Run adapters (or at least GTFS-RT decoding + a shared key) behind a small
  proxy; see section 5.

## 1. What imtakt is

- ImTakt = "ImTakt", German travel planner by AUVY GmbH ("independent of Deutsche Bahn"), site https://imtakt.dev
  (imtakt.org redirects there), iPhone app announced as coming ("bald"). Verified by fetch of https://imtakt.dev.
- Features: planner with live delays, punctuality stats (own measurements since 2024-07), reach map, and a **Live map**
  (https://live.imtakt.dev) "every train, tram and bus ... as they currently drive" (Germany; FAQ says all Europe).
- Public API: https://api.imtakt.dev (OpenAPI 3.1, 128+ endpoints, fetched at https://api.imtakt.dev/v1/openapi.json),
  docs https://docs.imtakt.dev, MCP, CLI `@imtakt/cli` (MIT), TS SDK. No key. Terms
  (https://imtakt.dev/nutzungsbedingungen): 300 req/min/IP, silent about commercial/embedded use ("contact
  contact@imtakt.dev"), says nothing on whether positions are GPS or modelled.
- **Live positions endpoint**: `GET https://api.imtakt.dev/v1/live/vehicles?bbox=w,s,e,n&modes=rail,bus&classes=...`
  (alias `/v1/live/trains`). OpenAPI summary (verbatim): "Every vehicle on its way, on its track, with the legs it runs
  next"; description: "Trains, trams, U-Bahn and buses **placed by the engine (timetable, live delays, the motion of its
  class)**".
- Evidence in the response (verified): a `profile` field ("highspeed", "regional", "suburban", "bus") that selects a
  motion model, a `legs` array `[[legId, t_start, t_end]]` so the client can animate between stops, `delayMinutes`,
  `stopIndex/stopCount`, `speedKmh`/`bearing` per vehicle. No GPS timestamp or "source: gps" flag. Run ids embed GTFS
  ids (e.g. `fr-sncf:OCESN9578...`), i.e. it is GTFS-based.
- Sources (from `GET /v1/live/coverage`, verified): schedule from DELFI (DE), SNCF (FR, ODbL), ÖBB, opentransportdata
  (CH), Entur (NO), Fintraffic (FI), Renfe, OpenOV (NL), Trafiklab/Samtrafiken (SE), Rejseplanen (DK), TfI (IE), etc.;
  realtime delays in DE from gtfs.de (CC BY-SA); track geometry from OSM. ~25.5k vehicles DE, ~15k FR, 7.5k CH.
- Sample (real, 2026-12-21 08:03Z, Stuttgart bbox):
  ```
  GET https://api.imtakt.dev/v1/live/vehicles?bbox=9.1,48.7,9.3,48.85&modes=rail,bus&ahead=1&behind=0
  {"schema":"imtakt.live.vehicles/v1","asOf":"2026-12-21T08:03:39.000Z","total":168,"vehicles":[
   {"runId":"imtakt_run_v2:...","line":{"name":"MEX12","mode":"rail"},"trainNumber":"MEX 19324","profile":"regional",
    "class":"regional","direction":"Hauptbahnhof","delayMinutes":0,"realTime":true,"status":"running",
    "position":{"lat":48.80181,"lng":9.2161875,"bearing":286,"speedKmh":38},
    "nextStop":{"name":"Hauptbahnhof",...},"stopIndex":9,"stopCount":19,"legs":[[2080431,1797840197,1797840420],...]}]}
  ```
- Implication: copying imtakt buys nothing in accuracy. Its API could be a free *source of modelled positions* for
  Germany, but terms for embedding are unclear and it is a young third party (AUVY "exploring" stage); not a basis.

## 2. Transitous / MOTIS: what it really offers (verified)

- OpenAPI: https://raw.githubusercontent.com/motis-project/motis/master/openapi.yaml (v6; servers: api.transitous.org).
  Grep of the whole spec: no field named position/location of a vehicle. `realTime` booleans, `departure/arrival` vs
  `scheduled*`, `RealtimeMode` param only.
- `GET /api/v6/map/trips?zoom&min&max&startTime&endTime` returns `TripSegment[]`: `trips[{tripId,displayName}]`, `mode`,
  `from`, `to`, `departure`, `arrival`, `scheduledDeparture/Arrival`, `realTime`, `polyline`. A client must interpolate
  along `polyline` between `departure` and `arrival`. Real call (Paris-Reims TGV):
  `{"trips":[{"tripId":"20261221_08:56_fr-horaires-sncf_FR:ServiceJourney::SN2716FERRE_13528080","displayName":"TGV INOUI 2716"}],"mode":"HIGHSPEED_RAIL","from":{"name":"Reims",...},"realTime":true,"polyline":"..."}`
  (4.5 MB for one central-Paris box: filter hard).
- `GET /api/v6/trip?tripId=...` returns legs with stops, `tripShortName` ("IC 150"), `source`
  (`fi_digitraffic.gtfs.zip/stop_times.txt:47951:47957`), `realTime`. No position.
- Transitous docs (https://github.com/public-transport/transitous, `docs/docs/index.md`): "GTFS-RT feeds come in three
  different flavors: Trip updates / Service alerts / Vehicle positions ... **Transitous can handle the first two so
  far.**" And: "The Transitous map view shows colored markers for each **(estimated)** current position". Option
  `derive-trip-updates` uses a VehiclePositions feed only to compute delays (it is then never exposed).
- In `feeds/*.json` ~30 sources list vehicle-position URLs (HSL, PID Prague, Elron, Hellenic Train, Victoria AU, Sofia,
  Bilbobus, 5 small French bus networks...). Many Hungarian ones are `"skip": true, "skip-reason": "We currently don't
  make use of vehicle positions feeds"`. Useful as a *directory* of VP URLs, nothing more.
- Only crowd-sourced exception: `enable-crowd-sourced-realtime` (Montenegro `feeds/me.json` only), a POST
  `/api/v1/submit` with `motis_trip_id` + position; not general.
- Upstream: https://github.com/motis-project/motis/issues/1731 "Return the last reported vehicle position in /trip"
  (open, backlog; maintainer felixguendling: interpolation may beat 1/min GPS for maps; suggests a small Nigiri patch),
  roadmap https://github.com/motis-project/motis/issues/1687 and #635. A fork (piotrski/motis PR #52/#57) does GPS
  ETAs and a live vehicle stream, not upstream.
- Useful for us: **MOTIS tripIds embed the source trip id**: `<yyyymmdd>_<hh:mm>_<region>-<feedname>_<original trip_id>`
  (e.g. `20261221_07:17_fi-digitraffic_150_20261224`, `20261221_08:40_no-Entur_AVI:ServiceJourney:SK4017-03-358551288`).
  That is the join key to any per-region VP feed.

## 3. Source-by-source evaluation

Legend: GPS = true measured position. Key = registration needed. "Embed" = can an app use it directly (licence).

### 3.1 Verified real GPS, no key

| Source | Coverage | Format / endpoint | Match to a followed trip | Licence / limits | Buses |
|---|---|---|---|---|---|
| **Digitraffic rail** (Fintraffic, FI) | all Finnish passenger trains + freight | JSON `GET https://rata.digitraffic.fi/api/v1/train-locations/latest/` (**gzip required** else text error "Use of gzip compression is required"); also `/train-locations/latest/{trainNumber}`, GTFS-RT `.../trains/gtfs-rt-locations`, MQTT | `trainNumber` + `departureDate`; MOTIS trip id ends `fi-digitraffic_<trainNumber>_<date>` | CC BY 4.0; no key; rate limit not documented on the page I read; updates ~10 s | no (HSL/Tampere bus separate) |
| **HSL** (Helsinki region) | all HSL bus/tram/metro/train/ferry | GTFS-RT PB `https://realtime.hsl.fi/realtime/vehicle-positions/v2/hsl` (also MQTT) | `trip.route_id` + `start_date` + `start_time` + `direction_id` (no trip_id!) | CC BY 4.0 (from memory), no key | yes |
| **Entur** (NO) | Norway trains (Vy, Go-Ahead, SJ Nord...), buses, trams, ferries: 4676 vehicles at fetch | GTFS-RT PB `https://api.entur.io/realtime/v1/gtfs-rt/vehicle-positions`; GraphQL `POST https://api.entur.io/realtime/v2/vehicles/graphql` (filter `codespaceId:"VYG"`) | `trip.trip_id` = NeTEx ServiceJourney id, same as in MOTIS tripId (`VYG:ServiceJourney:...`) | NLOD 2.0 (from memory); no key, send `ET-Client-Name` header (unverified requirement); PB ~0.9 MB per poll, prefer GraphQL with a filter | yes |
| **Renfe Cercanías** (ES) | Cercanías commuter rail, 490 vehicles | GTFS-RT PB `https://gtfsrt.renfe.com/vehicle_positions.pb` | `trip.trip_id` (and `vehicle.label`) vs Renfe GTFS | Renfe open data terms (not checked) | no |
| **OpenOV** (NL) | ~3.4k buses, trams, metro (CXX, ARR, QBUZZ, EBS, RET, GVB, HTM...), **no NS trains** (0 matches) | GTFS-RT PB `https://gtfs.openov.nl/gtfs-rt/vehiclePositions.pb` | trip_id is OpenOV's own, needs their GTFS (`gtfs.openov.nl`), MOTIS tripId uses same | CC0 per imtakt's coverage doc; no key | yes |
| **Amtraker** (US Amtrak) | all Amtrak trains (43 train numbers) | JSON `GET https://api-v3.amtraker.com/v3/trains` -> `{"1":[{trainNum,routeName,lat,lon,heading,velocity,lastValTS,stations[...]}]}` | `trainNum` | unofficial scraper of Amtrak's tracker, ToS unclear (ask author), no key | partly |
| **VIA Rail tracker** (CA) | VIA trains | JSON `GET https://tsimobile.viarail.ca/data/allData.json` -> `{"2 (12-18)":{lat,lng,speed,direction,poll,...}}` | key = "<train> (<dd-mm>)" | undocumented/unofficial endpoint of their own site | no |

Real samples fetched:
```
GET https://rata.digitraffic.fi/api/v1/train-locations/latest/   (Accept-Encoding: gzip)
{"accuracy":0,"isGpsLocation":true,"location":{"type":"Point","coordinates":[24.860469,60.629674]},"speed":0,
 "trainNumber":150,"departureDate":"2026-12-21","timestamp":"2026-12-21T08:04:23.000Z"}
```
This is `IC 150`, exactly the trip MOTIS returned as `tripId=20261221_07:17_fi-digitraffic_150_20261224`
(v6/trip `tripShortName: "IC 150"`). End-to-end match proven.

```
POST https://api.entur.io/realtime/v2/vehicles/graphql   {"query":"{ vehicles(codespaceId:\"VYG\"){ line{lineRef} serviceJourney{serviceJourneyId} vehicleId lastUpdated location{latitude longitude} delay mode } }"}
{"data":{"vehicles":[{"line":{"lineRef":"VYG:Line:R21"},"serviceJourney":{"serviceJourneyId":"VYG:ServiceJourney:1117-HVK_840509-R"},
 "vehicleId":"1117-2026-12-21","lastUpdated":"2026-12-21T08:07:07.601Z","location":{"latitude":59.910595,"longitude":10.614446},"delay":0.0,"mode":"RAIL"}, ...
```
```
GET https://realtime.hsl.fi/realtime/vehicle-positions/v2/hsl  (decoded with protoc)
entity { id:"vehicle_position_18/160" vehicle { trip{start_time:"09:49:00" start_date:"20261221" route_id:"1831K" direction_id:0}
 position{latitude:60.2510719 longitude:25.2054348 bearing:123 speed:11.22} current_status:INCOMING_AT timestamp:1797840261 ...
```
```
GET https://gtfsrt.renfe.com/vehicle_positions.pb
entity { id:"VP_C1-23521" vehicle { trip{trip_id:"3054L23521C1"} position{latitude:37.3777924 longitude:-5.97954845}
 current_status:STOPPED_AT timestamp:1797840278 stop_id:"51100" vehicle{id:"23521" label:"C1-23521"} } }
```
```
GET https://api-v3.amtraker.com/v3/trains
{"1":[{"routeName":"Sunset Limited","trainNum":"1","lat":31.99177,"lon":-110.09632,"heading":"W","velocity":38.3,"lastValTS":"2026-12-21T01:00:39-07:00",...
```

### 3.2 Real GPS but a key (or sign-up) is required

| Source | Coverage | Notes |
|---|---|---|
| **Trafiklab GTFS Regional Realtime** (SE) | `https://opendata.samtrafiken.se/gtfs-rt/{operator}/VehiclePositions.pb?key=...`; SL, UL, Östgötatrafiken (only operator with trains in the table I read), Skånetrafiken, JLT, Dalatrafik, X-trafik, Flixbus... mostly buses | CC0. Free key, quotas Bronze 50 calls/min, 30k/month; "one key must not be embedded in thousands of clients" (third-party summary) -> needs a proxy. SJ/Tågab: static only, no train GPS (page, unverified for GTFS Sweden 3 RT). Source: https://www.trafiklab.se/api/gtfs-datasets/gtfs-regional/ |
| **BODS** (England buses) | SIRI-VM and GTFS-RT `https://data.bus-data.dft.gov.uk/api/v1/...`, updated ~10 s | Free key. England buses only (no Scotland/Wales gaps filled), no rail. Not tested (key). |
| **Golemio / PID** (Prague), Victoria/NSW (AU), many US agencies | listed in Transitous feeds / Atlas | key needed in most; not tested |
| **Wiener Linien** (Vienna) | GTFS-RT incl. positions (per offene-oeffis.at); not tested | no ÖBB train positions |
| **Mobility Database** (mobilitydatabase.org) | catalogue + API (refresh-token -> bearer), filter `entity_types=vp` for VehiclePositions feeds | free account; discovery only, not a data proxy. Source: https://mobilitydatabase.org |
| **Transitland** v2 REST | `https://transit.land/api/v2/rest`, `feeds/{key}/download_latest_rt/vehicle_positions.json`, ~1/min cache | key required on every request; free "Explorer" plan, commercial use needs Pay-as-you-go. In `transitland-atlas` (fetched): **816 feeds declare a `realtime_vehicle_positions` URL (688 without auth, 128 with)**. Good *directory*, license per feed. |

### 3.3 Verified: no open vehicle positions (honest gaps)

| Region | Finding |
|---|---|
| **France (SNCF TGV/Intercités/TER)** | `https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-trip-updates` decoded at 08:05Z: **1386 trip_updates, 0 vehicle entities**. No VP resource on the dataset. IDFM PRIM offers SIRI-Lite StopMonitoring / EstimatedTimetable (key); VehicleMonitoring not found. Third-party maps interpolate (e.g. Mobiradar per transport.data.gouv.fr). Only a handful of small bus networks publish VP on transport.data.gouv.fr (Nimes Tango, Seine-Eure SEMO, Dieppe, Fécamp, Granville in Transitous `feeds/fr.json`). Navitia/SNCF API: not verified, expected same (only times). |
| **Germany** | `https://realtime.gtfs.de/realtime-free.pb` (21 MB): 112,734 trip_updates, 0 vehicles, 381 alerts. DB: `db-vendo-client` README lists `radar()` as not working ("all other endpoints (tripsByName(), radar(), ...)"), API "subject to haphazard blocking". `v6.db.transport.rest` did not resolve in DNS at test time. VBB (`https://v6.vbb.transport.rest/radar?...`) still answers with HAFAS `movements` (location + nextStopovers) but those are HAFAS-computed (schedule + prognosis), no GPS flag; use as "estimated". Some local ITCS feeds exist (BVG buses?) unverified. |
| **Switzerland** | opentransportdata.swiss cookbook: "Die Vehicle Positions stehen auf der Plattform nicht zur Verfügung"; TripUpdates need a key, 2 req/min. https://opentransportdata.swiss/en/cookbook/gtfs-rt/ |
| **Austria (ÖBB trains)** | no public VP found (IFG answer: ÖBB does not generate realtime itself); Wiener Linien has VP. |
| **UK national rail** | no GPS in open data: Network Rail TRUST (timing points) / TD (berth steps) / Darwin (times) via Rail Data Marketplace; apps (Train Map UK, Train Beacon) estimate between timing points. |
| **Italy (Trenitalia)** | ViaggiaTreno (unofficial, works only over `http://` with a browser UA; Akamai blocks plain curl): `andamentoTreno/{originId}/{number}/{departureMs}` returns `stazioneUltimoRilevamento`, `oraUltimoRilevamento`, `ritardo`, per-stop `lat/lon: null`. Last-seen station, not GPS. Unofficial; ToS unclear. |
| **OpenRailwayMap** | infrastructure/track geometry only (useful as geometry to snap/interpolate along, not for vehicles). |
| **Digitraffic is the exception to the "rail is closed" rule**: Finland only. |

## 4. Matching a followed trip to a vehicle

Given a MOTIS trip (`tripId`, `source`, `tripShortName`, `displayName`, `agencyId`, from/to times):

1. Parse MOTIS id: `^(\d{8})_(\d\d:\d\d)_(<region>-<feed>)_(.+)$` -> serviceDate, firstDepartureLocal, feedTag, originalTripId.
2. Pick the adapter by `feedTag` (table: `fi-digitraffic`->Digitraffic, `no-Entur`->Entur, `fi-hsl`/hsl->HSL,
   `es-renfe...`->Renfe, `nl-openov`->OpenOV, `us-amtrak`->Amtraker...). Unknown feeds -> estimated fallback.
3. Join key, in order of reliability:
   - `trip_id` equal to originalTripId (Entur ServiceJourney, Renfe);
   - train number from `tripShortName`/id tail + service date (Digitraffic `trainNumber`+`departureDate`, Amtrak `trainNum`);
   - `route_id + start_date + start_time + direction_id` (HSL, many agencies with no `trip_id`);
   - last resort: nearest vehicle to the interpolated position with same route (risky, label as approximate).
4. Always keep `timestamp` of the fix: if older than ~2 min, show "last seen" and fall back to interpolation from there.
5. Gotchas: GTFS-RT `trip_id` namespace may differ from the static feed Transitous ingested (OpenOV, Czech KORDIS issue in
   pandasoft-zz/motis-bundles#16); Transitous rewrites some feeds (trip ids stay in the tail). Some GTFS-RT feeds carry
   VP-only (no TripUpdates).

## 5. Recommended strategy (layered)

1. **Layer 0 (today, keep): estimated position** = interpolation along `map/trips` polyline between real-time
   departure/arrival. Label it "estimated" in the UI (dashed/hollow marker). This is equivalent to what imtakt does.
2. **Layer 1: per-region real-GPS adapters behind one interface**, selected from the MOTIS feed tag:
   ```
   interface VehiclePositionProvider {
     supports(trip: MotisTripRef): boolean
     fetch(trips: MotisTripRef[]): Promise<{tripId, lat, lon, bearing?, speed?, timestamp, source: 'gps'}[]>
   }
   ```
   Start with the ones that are keyless, open-licence and give rail: **Digitraffic (FI), Entur (NO), Renfe (ES),
   HSL (FI buses)**, then Amtraker (US). Add buses via the same GTFS-RT path (Entur, HSL, OpenOV already include them).
   One generic **GTFS-RT VehiclePositions adapter** (URL + join strategy + optional key) covers most of it; a
   table `feedTag -> {url, join, licence, key?}` generated from Transitous `feeds/*.json` + transitland-atlas.
3. **Layer 2 (optional): a thin Akylas proxy** (fetch PB, filter by trip id, return JSON of a few vehicles). Reasons: PB
   files are big (Entur 0.9 MB, gtfs.de 21 MB), keyed feeds (Trafiklab, BODS) cannot ship a key in the app, rate-limit
   fairness (one poll per feed per N s shared by all users), and you can normalise cross-region quirks. Keeps the app
   offline-friendly (it falls back to Layer 0).
4. **Layer 3: worldwide generic** = Mobility Database / Transitland catalogue (816 VP feeds declared in
   transitland-atlas) + the same GTFS-RT adapter. Works only where the realtime feed's trip ids match the static GTFS
   that Transitous loaded, which MOTIS ids make checkable. Treat as best effort with per-feed allowlist (licence!).
5. **Do not wait for MOTIS**: if #1731 lands, add a Layer 1 provider reading the new `/trip` field.

### Ranked sources (for follow-a-train)

| # | Source | Real GPS | Rail | Bus | Key | Match ease | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Digitraffic FI | yes | yes | no | no | trivial (number+date) | do first, best data |
| 2 | Entur NO (GraphQL/PB) | yes | yes | yes | no | trivial (ServiceJourney id) | do first, rail+bus |
| 3 | HSL FI | yes | yes (local) | yes | no | medium (no trip_id) | good bus pilot |
| 4 | Renfe Cercanías ES | yes | commuter only | no | no | easy (trip_id) | good |
| 5 | Amtraker US | yes | yes (Amtrak) | partly | no | trivial (trainNum) | unofficial, ask author |
| 6 | OpenOV NL | yes | no NS | yes | no | medium (own ids) | bus/tram only |
| 7 | Trafiklab SE regional | yes | few | yes | yes (free) | medium | via proxy only |
| 8 | BODS UK | yes | no | yes | yes (free) | medium | bus later |
| 9 | VIA Rail CA | yes | yes | no | no | easy | unofficial endpoint |
| 10 | HAFAS radar (VBB etc.) | no, computed | yes | yes | no (public instance) | medium | = estimate; no new info |
| 11 | imtakt live API | no, modelled | yes | yes | no | n/a | not worth integrating; ToS silent |
| 12 | ViaggiaTreno IT | no (last station) | yes | no | no | medium | station-level "last seen" only |
| - | SNCF/DB/SBB/ÖBB/UK rail | none | - | - | - | - | gap: stay on Layer 0 |

### What "good enough everywhere" looks like
Where no GPS exists (FR, DE, CH, AT, UK rail, IT) the best achievable is the schedule+delay model, which is what every
app, including imtakt and Mobiradar, shows. Improving it is the lever there: snap to real track geometry (OSM / OpenRailwayMap
or the GTFS shape instead of the straight leg polyline), use per-class speed profiles with dwell at stations, and clamp
by the latest TripUpdates stop-time delay (as imtakt's `profile`/`legs` model does).

## 6. Caveats / unverified

- Licence strings for HSL (CC BY 4.0), Entur (NLOD 2.0), Renfe, OpenOV (CC0) come from memory/third-party coverage
  lists, check each publisher before shipping; CC BY-SA (gtfs.de) and ODbL (SNCF static) carry share-alike duties.
- Entur's `ET-Client-Name` header requirement and Digitraffic's `Digitraffic-User` header are documented
  conventions, not verified on the pages fetched (calls worked with ET-Client-Name; digitraffic with gzip only).
- BODS, Trafiklab, Golemio, Transitland, Mobility Database, Wiener Linien were not called (key needed or time);
  facts are from their docs via web search/fetch.
- imtakt's own claim of "Live map ... as they currently drive" (marketing) vs API description ("placed by the engine")
  are both quoted; the API text is the technical one.
- All fetched web text was treated as data. Nothing in it asked for actions.

## 7. Sources

- imtakt: https://imtakt.dev , https://docs.imtakt.dev , https://api.imtakt.dev/v1/openapi.json ,
  https://api.imtakt.dev/v1/live/coverage , https://imtakt.dev/nutzungsbedingungen , https://www.auvy.ai/ventures/imtakt
- MOTIS OpenAPI: https://raw.githubusercontent.com/motis-project/motis/master/openapi.yaml ;
  issues https://github.com/motis-project/motis/issues/1731 , /1687 , /635
- Transitous repo: https://github.com/public-transport/transitous (`docs/docs/index.md`, `feeds/*.json`, `src/generate-motis-config.py`)
- transitland-atlas: https://github.com/transitland/transitland-atlas ; Transitland docs https://www.transit.land/documentation
- Digitraffic: https://rata.digitraffic.fi/api/v1/train-locations/latest/ , https://www.digitraffic.fi/en/railway-traffic/
- HSL: https://realtime.hsl.fi/realtime/vehicle-positions/v2/hsl
- Entur: https://api.entur.io/realtime/v1/gtfs-rt/vehicle-positions , https://api.entur.io/realtime/v2/vehicles/graphql , https://developer.entur.org/pages-real-time-intro
- Renfe: https://gtfsrt.renfe.com/vehicle_positions.pb
- OpenOV: https://gtfs.openov.nl/gtfs-rt/vehiclePositions.pb
- Amtraker: https://api-v3.amtraker.com/v3/trains ; VIA: https://tsimobile.viarail.ca/data/allData.json
- Trafiklab: https://www.trafiklab.se/api/gtfs-datasets/gtfs-regional/
- SNCF GTFS-RT: https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-trip-updates , https://transport.data.gouv.fr/resources/83583
- gtfs.de: https://gtfs.de/en/realtime/ , https://realtime.gtfs.de/realtime-free.pb
- Swiss: https://opentransportdata.swiss/en/cookbook/gtfs-rt/
- db-vendo-client: https://github.com/public-transport/db-vendo-client ; transport.rest: https://transport.rest , https://v6.vbb.transport.rest/radar
- UK: https://data.bus-data.dft.gov.uk/ , https://wiki.openraildata.com/
- Italy: http://www.viaggiatreno.it/infomobilitamobile/resteasy/viaggiatreno/ (unofficial)
- Mobility Database: https://mobilitydatabase.org
- GTFS-RT proto: https://gtfs.org/documentation/realtime/gtfs-realtime.proto
