import type { Catalog } from "@/lib/catalog-store";
import type { Destination, Origin, Vibe } from "@/lib/types";

// A small, fixed set of destinations for the unit tests, so tests never depend on the live database content.
// Goa (beach), Manali and Shimla (hills, close together for multi-city), and one international place.
const RAW: Destination[] = [
  {
    "id": "goa",
    "name": "Goa",
    "state": "Goa",
    "lat": 15.4909,
    "lng": 73.8278,
    "tags": [
      "beach",
      "party",
      "honeymoon",
      "food",
      "nature"
    ],
    "for": [
      "friends",
      "couple",
      "solo",
      "family"
    ],
    "clim": "beach",
    "best": [
      11,
      12,
      1,
      2
    ],
    "avoid": [
      6,
      7,
      8
    ],
    "stay": 1500,
    "food": 700,
    "local": 500,
    "act": 500,
    "rail": 0,
    "air": 0,
    "rating": 4.6,
    "easy": true,
    "desc": "Beaches, Portuguese lanes, sunsets and nightlife.",
    "hl": [
      "Baga & Calangute: the North Goa beach and party strip",
      "Fort Aguada sunset and Sinquerim beach",
      "Old Goa churches: Basilica of Bom Jesus",
      "Fontainhas Latin Quarter walk in Panaji",
      "Palolem & Butterfly Beach: calm South Goa",
      "Chapora Fort sunset view",
      "Anjuna flea market (Wednesdays)",
      "Dudhsagar Falls jeep safari (Oct–May)"
    ],
    "eat": [
      "Goan fish thali",
      "Prawn balchão",
      "Pork vindaloo",
      "Bebinca",
      "Vegetable xacuti"
    ],
    "tips": [
      "Rent a scooter for ₹300–500/day, the cheapest way around",
      "North for nightlife, South for peace",
      "Christmas–New Year stays cost 2–3x, so book early"
    ],
    "skip": [
      "Water-sports touts on Baga beach: compare prices first"
    ],
    "near": "Divar Island or Gokarna"
  },
  {
    "id": "manali",
    "name": "Manali",
    "state": "Himachal Pradesh",
    "lat": 32.2432,
    "lng": 77.1892,
    "tags": [
      "mountains",
      "snow",
      "adventure",
      "honeymoon",
      "nature"
    ],
    "for": [
      "friends",
      "couple",
      "family",
      "solo"
    ],
    "clim": "hill",
    "best": [
      3,
      4,
      5,
      6,
      10,
      12,
      1
    ],
    "avoid": [
      7,
      8
    ],
    "stay": 1300,
    "food": 600,
    "local": 1200,
    "act": 900,
    "rail": 310,
    "air": 50,
    "rating": 4.5,
    "kids": true,
    "desc": "Snow peaks, apple orchards, cafés and Solang adventures.",
    "hl": [
      "Mall Road & Old Manali café hopping",
      "Hadimba Temple in the deodar forest",
      "Solang Valley: paragliding, ropeway, snow",
      "Atal Tunnel & Sissu (Lahaul side)",
      "Rohtang Pass (permit needed, May–Nov)",
      "Jogini Waterfall trek from Vashisht",
      "Vashisht hot springs",
      "Naggar Castle & Roerich Art Gallery"
    ],
    "eat": [
      "Siddu",
      "Trout fish",
      "Himachali dham",
      "Momos & thukpa",
      "Seabuckthorn tea"
    ],
    "tips": [
      "Overnight Volvo from Delhi is cheaper than flying to Bhuntar",
      "Rohtang needs an online permit, so book a day ahead",
      "Carry layers: it gets cold at night even in summer"
    ],
    "skip": [
      "Snow-gear rental shops near Solang that overcharge, bargain hard"
    ],
    "near": "Kasol & Tosh (2 h)"
  },
  {
    "id": "shimla",
    "name": "Shimla",
    "state": "Himachal Pradesh",
    "lat": 31.1048,
    "lng": 77.1734,
    "tags": [
      "mountains",
      "snow",
      "heritage",
      "honeymoon"
    ],
    "for": [
      "family",
      "couple",
      "friends"
    ],
    "clim": "hill",
    "best": [
      3,
      4,
      5,
      6,
      12,
      1
    ],
    "avoid": [
      7,
      8
    ],
    "stay": 1500,
    "food": 600,
    "local": 600,
    "act": 300,
    "rail": 90,
    "air": 22,
    "rating": 4.3,
    "easy": true,
    "kids": true,
    "desc": "Colonial hill station, toy train and snowy Kufri.",
    "hl": [
      "Kalka–Shimla toy train (UNESCO)",
      "Mall Road & The Ridge",
      "Jakhoo Temple hike",
      "Kufri for snow & yak rides",
      "Christ Church & Scandal Point",
      "Mashobra & Naldehra drive",
      "Viceregal Lodge tour",
      "Chail Palace day trip"
    ],
    "eat": [
      "Chana madra",
      "Siddu",
      "Mall Road bakery treats",
      "Himachali mutton curry"
    ],
    "tips": [
      "Book the toy train early, it sells out",
      "Mall Road is pedestrian-only, so wear good shoes",
      "Snow is most likely in late Dec–Jan"
    ],
    "skip": [
      "Pony rides at Kufri at quoted prices: fix the fare before you start"
    ],
    "near": "Chail or Narkanda (2 h)"
  },
  {
    "id": "thailand",
    "name": "Bangkok & Phuket",
    "state": "Thailand",
    "country": "Thailand",
    "intl": true,
    "lat": 13.7563,
    "lng": 100.5018,
    "tags": [
      "beach",
      "party",
      "food",
      "adventure",
      "honeymoon"
    ],
    "for": [
      "friends",
      "couple",
      "solo",
      "family"
    ],
    "clim": "trop",
    "best": [
      11,
      12,
      1,
      2,
      3
    ],
    "avoid": [
      9,
      10
    ],
    "visa": "Visa-free for Indians (check latest rules)",
    "visaEasy": true,
    "stay": 2200,
    "food": 1000,
    "local": 800,
    "act": 1500,
    "rail": null,
    "air": 0,
    "modes": [
      "flight"
    ],
    "rating": 4.6,
    "kids": true,
    "desc": "Street food, temples, islands and nightlife.",
    "hl": [
      "Grand Palace & Wat Pho",
      "Chatuchak / night markets",
      "Phi Phi island boat day",
      "Phuket Old Town",
      "Big Buddha Phuket",
      "Patong Bangla Road nightlife",
      "Floating market day trip",
      "Thai massage & cooking class"
    ],
    "eat": [
      "Pad thai",
      "Mango sticky rice",
      "Tom yum",
      "Veg options at Indian restaurants",
      "Thai chicken green curry",
      "Thai iced tea"
    ],
    "tips": [
      "AirAsia/IndiGo sales can make return flights cheaper than domestic",
      "Grab app for taxis",
      "Get a local SIM at the airport"
    ],
    "skip": [
      "Tuk-tuk 'city tours' that end at gem shops"
    ],
    "near": "Krabi or Pattaya"
  }
];

const AIRPORT: Record<string, string> = { goa: "GOI", manali: "KUU", shimla: "SLV", thailand: "BKK" };
export const TEST_DESTINATIONS: Destination[] = RAW.map((d) => ({ ...d, iata: AIRPORT[d.id] }));

export const TEST_ORIGINS: Origin[] = [
  { id: "delhi", name: "Delhi", lat: 28.6139, lng: 77.209, iata: "DEL" },
  { id: "mumbai", name: "Mumbai", lat: 19.076, lng: 72.8777, iata: "BOM" },
  { id: "bengaluru", name: "Bengaluru", lat: 12.9716, lng: 77.5946, iata: "BLR" },
  { id: "chennai", name: "Chennai", lat: 13.0827, lng: 80.2707, iata: "MAA" },
];

export const TEST_VIBES: Vibe[] = [
  { id: "beach", label: "Beach" },
  { id: "mountains", label: "Mountains" },
  { id: "heritage", label: "Heritage" },
];

export const TEST_CATALOG: Catalog = { destinations: TEST_DESTINATIONS, origins: TEST_ORIGINS, vibes: TEST_VIBES };
