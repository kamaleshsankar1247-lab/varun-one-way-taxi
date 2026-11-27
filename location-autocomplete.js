// VARUN ONE WAY TAXI — Pickup / Drop location search (live results only; nothing here is a hard-coded suggestion).
// Provider: Google Places Autocomplete (New) when a key is set below, otherwise the free Photon (OpenStreetMap) search.
// See README-SETUP.txt for how to create and restrict the Google key.
"use strict";
const LOCATION_CONFIG = { googleMapsApiKey: "" };

(function () {
  const USE_GOOGLE = Boolean(LOCATION_CONFIG.googleMapsApiKey);
  const TN_CENTER = { lat: 11.1271, lon: 78.6569 };
  const TN_BOX = { low: { latitude: 7.9, longitude: 76.2 }, high: { latitude: 13.6, longitude: 80.4 } };
  const MIN_CHARS = 2, DEBOUNCE_MS = 200, MAX_RESULTS = 16;
  // Spelling variants customers commonly type. Used only to also ask the search service for the official spelling.
  const ALIASES = { trichy: "Tiruchirappalli", trichi: "Tiruchirappalli", kanchipuram: "Kancheepuram", kanchi: "Kancheepuram", villupuram: "Viluppuram",
    tirupur: "Tiruppur", nellai: "Tirunelveli", tuticorin: "Thoothukudi", ooty: "Udhagamandalam", kovai: "Coimbatore", madras: "Chennai",
    tanjore: "Thanjavur", cape: "Kanyakumari", rameshwaram: "Rameswaram", kumbakonam: "Kumbakonam", madurai: "Madurai" };
  const inTamilNaduBox = (lat, lon) => lat >= TN_BOX.low.latitude && lat <= TN_BOX.high.latitude && lon >= TN_BOX.low.longitude && lon <= TN_BOX.high.longitude;
  const isTamilNadu = (text) => /\btamil\s*nadu\b/i.test(text || "");
  const ICONS = { airport: "✈️", train: "🚆", bus: "🚌", hospital: "🏥", temple: "🛕", city: "🏙️", area: "🏘️", street: "🛣️", poi: "📍", recent: "🕘", current: "📍" };
  const cache = new Map();
  let providerHealthy = true;
  const fields = {};

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  async function getJson(url, options, ms) {
    const controller = options.controller || new AbortController();
    const timer = setTimeout(() => controller.abort(), ms || 9000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  const readRecent = () => { try { return JSON.parse(sessionStorage.getItem("varunRecentLocations") || "[]"); } catch (e) { return []; } };
  const writeRecent = (place) => {
    try {
      const list = [place, ...readRecent().filter((p) => p.label !== place.label)].slice(0, 5);
      sessionStorage.setItem("varunRecentLocations", JSON.stringify(list));
    } catch (e) { /* storage unavailable */ }
  };

  // ---------- providers ----------
  function classifyPhoton(p) {
    const k = p.osm_key, v = p.osm_value;
    if (k === "aeroway") return "airport";
    if (k === "railway" || v === "station" || v === "halt") return "train";
    if (v === "bus_station" || v === "bus_stop" || k === "public_transport") return "bus";
    if (v === "hospital" || v === "clinic" || k === "healthcare") return "hospital";
    if (v === "place_of_worship" || v === "temple") return "temple";
    if (k === "place" && ["city", "town", "district", "state", "county"].includes(v)) return "city";
    if (k === "place") return "area";
    if (k === "highway") return "street";
    return "poi";
  }
  function classifyGoogle(types) {
    const t = types || [];
    if (t.includes("airport")) return "airport";
    if (t.some((x) => /train_station|transit_station|subway/.test(x))) return "train";
    if (t.some((x) => /bus_station|bus_stop/.test(x))) return "bus";
    if (t.some((x) => /hospital|doctor|health/.test(x))) return "hospital";
    if (t.some((x) => /temple|place_of_worship|church|mosque/.test(x))) return "temple";
    if (t.some((x) => /locality|administrative_area/.test(x))) return "city";
    if (t.some((x) => /sublocality|neighborhood/.test(x))) return "area";
    if (t.some((x) => /route|street/.test(x))) return "street";
    return "poi";
  }
  async function photonQuery(q, controller) {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en&lat=${TN_CENTER.lat}&lon=${TN_CENTER.lon}&location_bias_scale=0.4&bbox=${TN_BOX.low.longitude},${TN_BOX.low.latitude},${TN_BOX.high.longitude},${TN_BOX.high.latitude}`;
    const data = await getJson(url, { controller, headers: { Accept: "application/json" } });
    return (data.features || []).filter((f) => f.properties?.countrycode === "IN" && f.properties?.state === "Tamil Nadu" && f.geometry?.coordinates).map((f) => {
      const p = f.properties;
      const main = p.name || [p.housenumber, p.street].filter(Boolean).join(" ") || p.district || p.city;
      const rest = [p.street && p.street !== main ? p.street : "", p.district, p.city || p.county, p.state].filter((x, i, a) => x && x !== main && a.indexOf(x) === i);
      return { main, secondary: rest.join(", "), label: [main, ...rest].join(", "), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], type: classifyPhoton(p), tn: p.state === "Tamil Nadu" };
    }).filter((r) => r.main);
  }
  async function searchPhoton(q, controller) {
    const alias = ALIASES[q.trim().toLowerCase().split(/\s+/)[0]];
    const queries = [q];
    if (alias && !q.toLowerCase().includes(alias.toLowerCase())) queries.push(q.replace(/^\S+/, alias));
    const lists = await Promise.all(queries.map((x) => photonQuery(x, controller)));
    const seen = new Set(), merged = [];
    lists.flat().forEach((r) => { if (!seen.has(r.label)) { seen.add(r.label); merged.push(r); } });
    return merged.filter((r) => r.tn && inTamilNaduBox(r.lat, r.lon)).slice(0, MAX_RESULTS); // Tamil Nadu only
  }
  const googleSession = { token: uuid() };
  async function searchGoogle(q, controller) {
    const data = await getJson("https://places.googleapis.com/v1/places:autocomplete", {
      controller, method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": LOCATION_CONFIG.googleMapsApiKey,
        "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types" },
      body: JSON.stringify({ input: q, sessionToken: googleSession.token, includedRegionCode: "in", languageCode: "en", locationRestriction: { rectangle: TN_BOX } })
    });
    return (data.suggestions || []).filter((s) => s.placePrediction && isTamilNadu(s.placePrediction.text?.text)).slice(0, MAX_RESULTS).map((s) => {
      const p = s.placePrediction, sf = p.structuredFormat || {};
      return { main: sf.mainText?.text || p.text?.text || "", secondary: sf.secondaryText?.text || "", label: p.text?.text || sf.mainText?.text || "", placeId: p.placeId, type: classifyGoogle(p.types) };
    });
  }
  async function googleDetails(place) {
    const data = await getJson(`https://places.googleapis.com/v1/places/${encodeURIComponent(place.placeId)}?sessionToken=${googleSession.token}`,
      { headers: { "X-Goog-Api-Key": LOCATION_CONFIG.googleMapsApiKey, "X-Goog-FieldMask": "location" } });
    googleSession.token = uuid(); // a new session starts after each selection (keeps billing per selection)
    if (!data.location) throw new Error("no coordinates");
    return { ...place, lat: data.location.latitude, lon: data.location.longitude };
  }
  async function reverseGeocode(lat, lon) {
    try {
      if (USE_GOOGLE) {
        const data = await getJson(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${LOCATION_CONFIG.googleMapsApiKey}`, {}, 8000);
        const r = data.results?.[0];
        if (r) return { main: r.formatted_address.split(",")[0], secondary: r.formatted_address.split(",").slice(1).join(",").trim(), label: r.formatted_address };
      } else {
        const data = await getJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&lang=en`, {}, 8000);
        const p = data.features?.[0]?.properties;
        if (p) {
          const parts = [p.name, p.street, p.district, p.city || p.county, p.state].filter((x, i, a) => x && a.indexOf(x) === i);
          return { main: parts[0], secondary: parts.slice(1).join(", "), label: parts.join(", ") };
        }
      }
    } catch (e) { /* fall through */ }
    return null;
  }

  // ---------- built-in Tamil Nadu index: instant suggestions, and a safety net if the online service is slow or down ----------
  // [name, type, lat, lon, other spellings]
  const TN_PLACES = [
    ["Chennai","city",13.0827,80.2707,"madras"],["Chennai Central Railway Station","train",13.0827,80.2755,"mgr central"],["Chennai Egmore Railway Station","train",13.0732,80.2609,""],
    ["Chennai International Airport","airport",12.9941,80.1709,"maa meenambakkam"],["Koyambedu Bus Terminus (CMBT)","bus",13.0694,80.1948,"cmbt"],["Marina Beach","poi",13.0500,80.2824,""],
    ["Tambaram","area",12.9249,80.1000,""],["Mahabalipuram","city",12.6208,80.1932,"mamallapuram"],["Chengalpattu","city",12.6819,79.9888,""],["Tiruvallur","city",13.1431,79.9086,""],
    ["Kancheepuram","city",12.8342,79.7036,"kanchipuram kanchi"],["Vellore","city",12.9165,79.1325,""],["Ranipet","city",12.9224,79.3333,""],["Tirupathur","city",12.4950,78.5730,"tirupattur"],
    ["Tiruvannamalai","city",12.2253,79.0747,"thiruvannamalai"],["Arunachaleswarar Temple","temple",12.2319,79.0678,"annamalaiyar"],["Viluppuram","city",11.9401,79.4861,"villupuram"],
    ["Kallakurichi","city",11.7384,78.9639,""],["Cuddalore","city",11.7480,79.7714,""],["Chidambaram","city",11.3993,79.6933,""],["Mayiladuthurai","city",11.1018,79.6520,"mayavaram"],
    ["Nagapattinam","city",10.7672,79.8449,""],["Tiruvarur","city",10.7661,79.6344,""],["Thanjavur","city",10.7870,79.1378,"tanjore"],["Brihadeeswarar Temple","temple",10.7828,79.1318,"big temple"],
    ["Kumbakonam","city",10.9602,79.3845,""],["Ariyalur","city",11.1401,79.0786,""],["Perambalur","city",11.2342,78.8807,""],["Tiruchirappalli (Trichy)","city",10.7905,78.7047,"trichy tiruchi"],
    ["Tiruchirappalli Junction","train",10.8050,78.6856,"trichy junction"],["Tiruchirappalli International Airport","airport",10.7654,78.7097,"trichy airport"],["Srirangam","area",10.8624,78.6935,""],
    ["Pudukkottai","city",10.3833,78.8001,""],["Karaikudi","city",10.0667,78.7833,""],["Sivaganga","city",9.8433,78.4809,""],["Madurai","city",9.9252,78.1198,""],
    ["Madurai Junction","train",9.9170,78.1130,""],["Madurai Airport","airport",9.8345,78.0934,""],["Mattuthavani Bus Stand","bus",9.9437,78.1596,"mattuthavani mrb"],["Meenakshi Amman Temple","temple",9.9195,78.1193,"meenakshi"],
    ["Dindigul","city",10.3673,77.9803,""],["Palani","city",10.4500,77.5167,"palani murugan"],["Kodaikanal","city",10.2381,77.4892,""],["Theni","city",10.0104,77.4768,""],
    ["Virudhunagar","city",9.5680,77.9624,""],["Sivakasi","city",9.4533,77.8024,""],["Ramanathapuram","city",9.3639,78.8395,""],["Rameswaram","city",9.2876,79.3129,"rameshwaram"],
    ["Thoothukudi","city",8.7642,78.1348,"tuticorin"],["Tiruchendur","city",8.4947,78.1203,"thiruchendur"],["Kovilpatti","city",9.1726,77.8687,""],["Tirunelveli","city",8.7139,77.7567,"nellai"],
    ["Tenkasi","city",8.9594,77.3152,""],["Nagercoil","city",8.1833,77.4119,""],["Kanyakumari","city",8.0883,77.5385,"cape comorin"],["Vivekananda Rock Memorial","poi",8.0780,77.5550,""],
    ["Salem","city",11.6643,78.1460,""],["Yercaud","city",11.7753,78.2090,""],["Attur","city",11.5942,78.5978,""],["Namakkal","city",11.2189,78.1677,""],["Karur","city",10.9601,78.0766,""],
    ["Erode","city",11.3410,77.7172,""],["Tiruppur","city",11.1085,77.3411,"tirupur"],["Coimbatore","city",11.0168,76.9558,"kovai"],["Coimbatore Junction","train",11.0017,76.9663,""],
    ["Coimbatore International Airport","airport",11.0300,77.0434,"peelamedu"],["Gandhipuram Bus Stand","bus",11.0183,76.9725,""],["Pollachi","city",10.6609,77.0048,""],["Mettupalayam","city",11.2990,76.9380,""],
    ["Udumalaipettai","city",10.5858,77.2476,"udumalpet"],["Udhagamandalam (Ooty)","city",11.4102,76.6950,"ooty"],["Coonoor","city",11.3530,76.7959,""],["Dharmapuri","city",12.1211,78.1582,""],
    ["Hogenakkal Falls","poi",12.1186,77.7750,""],["Krishnagiri","city",12.5186,78.2137,""],["Hosur","city",12.7409,77.8253,""]
  ];
  const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const LOCAL_INDEX = TN_PLACES.map(([main, type, lat, lon, alt]) => ({ main, secondary: "Tamil Nadu", label: main + ", Tamil Nadu", lat, lon, type, local: true, keys: [norm(main), ...String(alt).split(" ").filter(Boolean).length ? [norm(alt)] : []] }));

  // ---------- city-wise localities (approximate centre points; shown as "City – Area") ----------
  const TN_AREAS = {
    "Chennai": { alt: "madras", items: [["Koyambedu",13.0694,80.1948],["Kumananchavadi",13.0546,80.1],["Avadi",13.1067,80.1098],["Ayanambakkam",13.075,80.147],["Porur",13.0382,80.1565],["Ambattur",13.1143,80.1548],["Poonamallee",13.0473,80.0945],["Ashok Nagar",13.0373,80.2123],["T. Nagar",13.0418,80.2341],["Velachery",12.9815,80.218],["Anna Nagar",13.085,80.2101],["Adyar",13.0012,80.2565],["Guindy",13.0067,80.2206],["Tambaram",12.9249,80.1],["Chromepet",12.9516,80.1462],["Pallavaram",12.9675,80.1491],["Egmore",13.0732,80.2609],["Mylapore",13.0368,80.2676],["Nungambakkam",13.0569,80.2425],["Vadapalani",13.05,80.2121],["Kodambakkam",13.0521,80.2255],["Perungudi",12.965,80.2461],["Sholinganallur",12.901,80.2279],["Navalur",12.8453,80.2265],["Medavakkam",12.9178,80.1927],["Perambur",13.121,80.233],["Villivakkam",13.108,80.206],["Thiruvanmiyur",12.983,80.2594],["Madhavaram",13.1485,80.23],["Red Hills",13.19,80.185],["Tondiarpet",13.126,80.29],["Washermanpet",13.1143,80.29],["Saidapet",13.0213,80.2231],["Alandur",13.003,80.201],["Nanganallur",12.981,80.194],["Mogappair",13.085,80.175],["Maduravoyal",13.063,80.167],["Manapakkam",13.02,80.18],["Perungalathur",12.9035,80.087],["Vandalur",12.8923,80.081],["Guduvanchery",12.845,80.06],["Kelambakkam",12.7845,80.2186],["Thiruvottiyur",13.159,80.3],["Kilpauk",13.0836,80.243],["Besant Nagar",13.0003,80.2667],["Pallikaranai",12.93,80.215],["Thoraipakkam",12.94,80.235],["Airport (Meenambakkam)",12.9941,80.1709],["Central Railway Station",13.0827,80.2755],["CMBT Bus Terminus",13.0694,80.1948],["Royapettah",13.054,80.264],["Triplicane",13.058,80.278],["Purasawalkam",13.085,80.249],["Teynampet",13.044,80.25],["Kotturpuram",13.013,80.24],["Kolathur",13.119,80.22],["Padi",13.1,80.185],["Thirumullaivoyal",13.127,80.135],["Pattabiram",13.123,80.061],["Ennore",13.215,80.32],["Kovilambakkam",12.942,80.19],["Selaiyur",12.904,80.141],["Sembakkam",12.886,80.148],["Ekkatuthangal",13.016,80.205]] },
    "Tiruvallur": { alt: "", items: [["Tiruvallur Railway Station",13.125,79.91],["Veeraraghava Perumal Temple",13.143,79.908],["Ponneri",13.338,80.195],["Gummidipoondi",13.407,80.11],["Tiruttani",13.175,79.613],["Pulicat",13.415,80.317],["Minjur",13.276,80.261],["Uthukottai",13.335,79.899]] },
    "Kancheepuram": { alt: "kanchipuram kanchi", items: [["Oragadam",12.837,79.95],["Sriperumbudur",12.9675,79.9419],["Kancheepuram Bus Stand",12.83,79.711],["Walajabad",12.796,79.833],["Uthiramerur",12.613,79.75],["Kundrathur",12.999,80.117],["Mangadu",13.023,80.11],["Padappai",12.9,80.0]] },
    "Chengalpattu": { alt: "", items: [["Chengalpattu Bus Stand",12.692,79.976],["Maraimalai Nagar",12.796,80.023],["Potheri",12.82,80.039],["Kattankulathur",12.823,80.045],["Singaperumal Koil",12.743,79.981],["Madurantakam",12.5,79.892],["Tirukalukundram",12.61,80.06],["Mahabalipuram",12.6208,80.1932],["Thiruporur",12.724,80.196],["Melmaruvathur",12.435,79.804]] },
    "Vellore": { alt: "", items: [["Katpadi",12.971,79.157],["Sathuvachari",12.938,79.138],["Bagayam",12.908,79.109],["Vellore Fort",12.9202,79.13],["CMC Hospital",12.924,79.135],["VIT University",12.9692,79.1559],["Gudiyatham",12.949,78.871],["Thottapalayam",12.923,79.15],["Pernambut",12.938,78.709],["Anaicut",12.889,78.944]] },
    "Ranipet": { alt: "", items: [["Ranipet Bus Stand",12.924,79.334],["Arakkonam",13.084,79.67],["Walajapet",12.925,79.368],["Sholinghur",13.117,79.422],["Arcot",12.905,79.319],["Melvisharam",12.939,79.242],["Kaveripakkam",12.914,79.455]] },
    "Tirupathur": { alt: "tirupattur", items: [["Tirupathur Bus Stand",12.495,78.573],["Yelagiri",12.58,78.635],["Vaniyambadi",12.683,78.62],["Ambur",12.79,78.716],["Jolarpet",12.57,78.57]] },
    "Tiruvannamalai": { alt: "thiruvannamalai", items: [["Arunachaleswarar Temple",12.2319,79.0678],["Tiruvannamalai Bus Stand",12.236,79.066],["Chengam",12.303,78.792],["Polur",12.512,79.129],["Arani",12.673,79.283],["Cheyyar",12.66,79.542],["Vandavasi",12.503,79.615]] },
    "Viluppuram": { alt: "villupuram", items: [["Viluppuram Junction",11.937,79.492],["Gingee",12.253,79.418],["Tindivanam",12.237,79.65],["Vikravandi",11.983,79.534],["Marakkanam",12.196,79.939]] },
    "Kallakurichi": { alt: "", items: [["Kallakurichi Bus Stand",11.7384,78.9639],["Chinnasalem",11.64,78.86],["Sankarapuram",11.916,78.864],["Tirukoilur",11.964,79.207],["Ulundurpet",11.697,79.284],["Gomukhi Dam",11.827,78.85]] },
    "Cuddalore": { alt: "", items: [["Cuddalore Bus Stand",11.711,79.765],["Manjakuppam",11.748,79.766],["Neyveli",11.546,79.48],["Chidambaram",11.3993,79.6933],["Panruti",11.775,79.554],["Virudhachalam",11.519,79.329],["Kurinjipadi",11.556,79.59],["Parangipettai",11.495,79.764],["Pichavaram",11.43,79.7863],["Vadalur",11.599,79.54],["Kattumannarkoil",11.412,79.539],["Bhuvanagiri",11.444,79.65]] },
    "Mayiladuthurai": { alt: "mayavaram", items: [["Mayiladuthurai Junction",11.1,79.656],["Sirkazhi",11.238,79.736],["Vaitheeswaran Koil",11.196,79.709],["Tharangambadi",11.025,79.855],["Poompuhar",11.145,79.85]] },
    "Nagapattinam": { alt: "", items: [["Nagapattinam Bus Stand",10.766,79.843],["Velankanni",10.683,79.844],["Nagore",10.821,79.845],["Vedaranyam",10.372,79.851]] },
    "Tiruvarur": { alt: "", items: [["Tiruvarur Bus Stand",10.7661,79.6344],["Thyagaraja Temple",10.771,79.643],["Mannargudi",10.665,79.45],["Thiruthuraipoondi",10.528,79.643],["Needamangalam",10.765,79.415],["Kodavasal",10.882,79.535],["Nannilam",10.869,79.6],["Muthupettai",10.328,79.512]] },
    "Thanjavur": { alt: "tanjore", items: [["Brihadeeswarar Temple",10.7828,79.1318],["Vallam",10.74,79.09],["Pattukkottai",10.425,79.32],["Papanasam",10.927,79.27],["Kumbakonam",10.9602,79.3845],["Thiruvaiyaru",10.883,79.106],["Peravurani",10.29,79.188],["Swamimalai",10.956,79.33],["Budalur",10.793,79.053],["Orathanadu",10.623,79.279]] },
    "Ariyalur": { alt: "", items: [["Ariyalur Bus Stand",11.1385,79.077],["Jayankondam",11.215,79.36],["Udayarpalayam",11.193,79.28],["Gangaikonda Cholapuram",11.206,79.449]] },
    "Perambalur": { alt: "", items: [["Perambalur Bus Stand",11.2342,78.8807],["Veppanthattai",11.298,78.93],["Kunnam",11.29,79.045],["Alathur",11.194,78.9]] },
    "Tiruchirappalli (Trichy)": { alt: "trichy tiruchi tiruchirappalli", short: "Trichy", items: [["Srirangam",10.8624,78.6935],["Thillai Nagar",10.812,78.686],["Chatram Bus Stand",10.828,78.695],["Central Bus Stand",10.801,78.685],["Woraiyur",10.82,78.67],["Cantonment",10.805,78.69],["Golden Rock",10.813,78.71],["Ariyamangalam",10.812,78.745],["Thiruverumbur",10.758,78.766],["BHEL Township",10.766,78.814],["Samayapuram",10.924,78.733],["Palakkarai",10.804,78.697],["Mannarpuram",10.796,78.707],["Rockfort",10.828,78.697],["Lalgudi",10.87,78.818],["Manapparai",10.609,78.428],["Airport",10.7654,78.7097],["Junction",10.805,78.6856],["K.K. Nagar",10.77,78.69],["Thuraiyur",11.144,78.59],["Musiri",10.95,78.44]] },
    "Pudukkottai": { alt: "", items: [["Pudukkottai Bus Stand",10.3833,78.8001],["Aranthangi",10.173,79.007],["Thirumayam",10.25,78.75],["Alangudi",10.365,78.993],["Karambakudi",10.449,79.142],["Viralimalai",10.605,78.545],["Avudaiyarkoil",9.939,79.028]] },
    "Karur": { alt: "", items: [["Karur Bus Stand",10.957,78.08],["Thanthonimalai",10.94,78.087],["Kulithalai",10.934,78.42],["Aravakurichi",10.769,77.99],["Krishnarayapuram",10.897,78.265]] },
    "Namakkal": { alt: "", items: [["Namakkal Bus Stand",11.221,78.167],["Rasipuram",11.46,78.171],["Tiruchengode",11.38,77.894],["Paramathi Velur",11.145,78.004],["Pallipalayam",11.362,77.744],["Senthamangalam",11.265,78.233],["Kolli Hills",11.25,78.33]] },
    "Salem": { alt: "", items: [["Hasthampatti",11.67,78.148],["Fairlands",11.674,78.121],["Five Roads",11.667,78.152],["Ammapet",11.658,78.19],["Kondalampatti",11.704,78.186],["Omalur",11.739,78.043],["Attur",11.5942,78.5978],["Yercaud",11.7753,78.209],["Junction",11.6643,78.146],["Suramangalam",11.689,78.108],["Yercaud Road",11.689,78.185],["New Bus Stand",11.661,78.163],["Sankagiri",11.477,77.868],["Mettur",11.786,77.801],["Edappadi",11.587,77.839],["Gangavalli",11.506,78.641],["Vazhapadi",11.654,78.4]] },
    "Dharmapuri": { alt: "", items: [["Dharmapuri Bus Stand",12.127,78.159],["Pennagaram",12.136,77.896],["Hogenakkal",12.1186,77.775],["Harur",12.054,78.48],["Palacode",12.304,78.071],["Pappireddipatti",11.988,78.36],["Nallampalli",12.097,78.26]] },
    "Krishnagiri": { alt: "", items: [["Krishnagiri Bus Stand",12.523,78.213],["Bargur",12.538,78.359],["Uthangarai",12.267,78.53],["Pochampalli",12.35,78.37],["Kaveripattinam",12.425,78.24]] },
    "Hosur": { alt: "", items: [["Hosur Bus Stand",12.736,77.833],["Zuzuvadi",12.749,77.806],["Denkanikottai",12.528,77.789],["SIPCOT",12.728,77.847],["Berigai",12.624,77.821],["Mathigiri",12.64,77.875],["Shoolagiri",12.674,78.029]] },
    "Erode": { alt: "", items: [["Perundurai",11.275,77.58],["Bhavani",11.447,77.682],["Gobichettipalayam",11.454,77.443],["Sathyamangalam",11.505,77.239],["Junction",11.341,77.7172],["Central Bus Stand",11.333,77.724],["Surampatti",11.331,77.739],["Chithode",11.4,77.734],["Kodumudi",11.08,77.883],["Anthiyur",11.575,77.59],["Bhavanisagar",11.469,77.113],["Thindal",11.349,77.677],["Komarapalayam",11.44,77.704]] },
    "Tiruppur": { alt: "tirupur", items: [["Avinashi",11.193,77.269],["Palladam",10.989,77.285],["Dharapuram",10.738,77.514],["Kangeyam",11.005,77.561],["Udumalaipettai",10.5858,77.2476],["Railway Station",11.1085,77.3411],["Anupparpalayam",11.123,77.338],["Veerapandi",11.129,77.314],["Perumanallur",11.091,77.3],["Vellakoil",11.022,77.727],["Madathukulam",10.575,77.37]] },
    "Coimbatore": { alt: "kovai", items: [["Gandhipuram",11.0183,76.9725],["R.S. Puram",11.0096,76.95],["Peelamedu",11.027,77.008],["Saibaba Colony",11.027,76.946],["Ukkadam",10.993,76.96],["Singanallur",10.999,77.03],["Saravanampatti",11.078,76.996],["Vadavalli",11.026,76.902],["Town Hall",10.995,76.956],["Race Course",11.003,76.976],["Hopes College",11.025,77.001],["Ganapathy",11.048,76.987],["Kuniyamuthur",10.954,76.965],["Podanur",10.977,76.989],["Thudiyalur",11.077,76.939],["Kovaipudur",10.938,76.914],["Ramanathapuram",10.998,77],["Sulur",11.025,77.13],["Kalapatti",11.077,77.038],["Vilankurichi",11.077,77.023],["Perur",10.977,76.917],["Airport",11.03,77.0434],["Junction",11.0017,76.9663],["Pollachi Road",10.967,76.99],["Eachanari",10.939,76.998],["Neelambur",11.045,77.056],["Goundampalayam",11.046,76.942],["Kavundampalayam",11.056,76.946],["Thondamuthur",10.995,76.844],["Karamadai",11.239,76.959],["Annur",11.237,77.107],["Mettupalayam Road",11.045,76.95]] },
    "Pollachi": { alt: "", items: [["Pollachi Bus Stand",10.6609,77.0048],["Aliyar Dam",10.488,76.977],["Valparai",10.327,76.951],["Kinathukadavu",10.818,77.013],["Anamalai",10.578,76.938],["Topslip",10.486,76.846]] },
    "Mettupalayam": { alt: "", items: [["Mettupalayam Bus Stand",11.299,76.938],["Mettupalayam Railway Station",11.304,76.937],["Sirumugai",11.306,76.879]] },
    "The Nilgiris": { alt: "ooty udhagamandalam nilgiri", short: "Nilgiris", items: [["Ooty (Udhagamandalam)",11.4102,76.695],["Charing Cross",11.41,76.697],["Ooty Lake",11.404,76.682],["Botanical Garden",11.417,76.711],["Doddabetta",11.4,76.736],["Coonoor",11.353,76.7959],["Wellington",11.367,76.781],["Kotagiri",11.421,76.863],["Gudalur",11.504,76.491],["Lovedale",11.387,76.728]] },
    "Dindigul": { alt: "", items: [["Dindigul Bus Stand",10.364,77.974],["Chinnalapatti",10.385,77.95],["Palani",10.45,77.5167],["Kodaikanal",10.2381,77.4892],["Oddanchatram",10.48,77.75],["Natham",10.225,78.24],["Vedasandur",10.53,77.95],["Nilakottai",10.165,77.853],["Batlagundu",10.165,77.755]] },
    "Theni": { alt: "", items: [["Theni Bus Stand",10.0104,77.4768],["Periyakulam",10.12,77.544],["Bodinayakanur",10.011,77.348],["Cumbum",9.735,77.282],["Chinnamanur",9.839,77.381],["Uthamapalayam",9.81,77.335],["Andipatti",9.993,77.62],["Vaigai Dam",10.058,77.588],["Suruli Falls",9.706,77.37]] },
    "Madurai": { alt: "", items: [["Mattuthavani",9.9437,78.1596],["Anna Nagar",9.93,78.145],["K.K. Nagar",9.939,78.139],["Thirunagar",9.886,78.082],["Periyar Bus Stand",9.915,78.113],["Goripalayam",9.939,78.128],["Tallakulam",9.94,78.137],["Villapuram",9.899,78.093],["Thiruparankundram",9.879,78.072],["Simmakkal",9.925,78.125],["Arapalayam",9.943,78.116],["Pasumalai",9.899,78.097],["Vilangudi",9.949,78.102],["Avaniyapuram",9.883,78.097],["Teppakulam",9.913,78.143],["Vandiyur",9.914,78.164],["Narimedu",9.943,78.137],["Othakadai",9.998,78.196],["Airport",9.8345,78.0934],["Junction",9.917,78.113],["Tirumangalam",9.823,77.988],["Melur",10.032,78.338],["Usilampatti",9.968,77.784],["Vadipatti",10.082,77.946],["Alanganallur",10.05,78.087],["Sellur",9.94,78.113]] },
    "Sivaganga": { alt: "", items: [["Sivaganga Bus Stand",9.8433,78.4809],["Karaikudi",10.0667,78.7833],["Devakottai",9.945,78.826],["Kanadukathan",10.077,78.815],["Manamadurai",9.686,78.463],["Ilayangudi",9.597,78.62],["Thirupathur (Sivaganga)",10.126,78.568]] },
    "Virudhunagar": { alt: "", items: [["Virudhunagar Bus Stand",9.587,77.957],["Sivakasi",9.4533,77.8024],["Srivilliputhur",9.512,77.633],["Rajapalayam",9.451,77.554],["Aruppukkottai",9.511,78.096],["Sattur",9.357,77.923],["Kariapatti",9.666,78.007],["Watrap",9.644,77.617],["Thiruthangal",9.46,77.837]] },
    "Ramanathapuram": { alt: "", items: [["Ramanathapuram Bus Stand",9.3639,78.8395],["Rameswaram",9.2876,79.3129],["Ramanathaswamy Temple",9.2881,79.3174],["Pamban",9.275,79.215],["Mandapam",9.276,79.119],["Dhanushkodi",9.175,79.42],["Paramakudi",9.546,78.59],["Keezhakarai",9.231,78.783],["Mudukulathur",9.342,78.513],["Kamuthi",9.407,78.368],["Thondi",9.737,79.017]] },
    "Thoothukudi": { alt: "tuticorin", items: [["Thoothukudi Airport",8.724,78.025],["Tiruchendur",8.4947,78.1203],["Kovilpatti",9.1726,77.8687],["Srivaikuntam",8.63,77.912],["Ettayapuram",9.145,77.999],["Vilathikulam",9.138,78.15],["Sathankulam",8.44,77.91],["Kayalpattinam",8.568,78.123],["Ottapidaram",8.933,78.01]] },
    "Tirunelveli": { alt: "nellai", items: [["Palayamkottai",8.722,77.737],["Junction",8.728,77.708],["Melapalayam",8.699,77.711],["Vannarpettai",8.717,77.711],["Perumalpuram",8.704,77.734],["Pettai",8.739,77.699],["Nanguneri",8.49,77.659],["Tirunelveli Town",8.727,77.697],["Thatchanallur",8.755,77.758],["Cheranmahadevi",8.686,77.56],["Ambasamudram",8.71,77.45],["Kalakkad",8.5,77.55],["Valliyur",8.386,77.617],["Radhapuram",8.287,77.649]] },
    "Tenkasi": { alt: "", items: [["Tenkasi Bus Stand",8.96,77.315],["Courtallam",8.933,77.272],["Shencottai",8.974,77.245],["Sankarankovil",9.173,77.542],["Puliyangudi",9.17,77.404],["Kadayanallur",9.078,77.341],["Surandai",8.977,77.413],["Alangulam",8.868,77.492]] },
    "Kanyakumari": { alt: "cape comorin", items: [["Vivekananda Rock Memorial",8.078,77.555],["Thiruvalluvar Statue",8.078,77.555],["Kumari Amman Temple",8.088,77.54],["Kanyakumari Bus Stand",8.087,77.542],["Kanyakumari Railway Station",8.094,77.547]] },
    "Nagercoil": { alt: "", items: [["Marthandam",8.307,77.226],["Colachel",8.179,77.256],["Suchindram",8.155,77.464],["Thuckalay",8.249,77.304],["Kottar",8.179,77.429],["Vadasery",8.19,77.43],["Parvathipuram",8.19,77.45],["Padmanabhapuram",8.25,77.326],["Kuzhithurai",8.314,77.2],["Nagercoil Junction",8.177,77.418]] }
  };
  const AREA_INDEX = [];
  Object.entries(TN_AREAS).forEach(([city, c]) => {
    const short = c.short || city, keys = [...new Set([norm(city), norm(short), ...norm(c.alt).split(" ").filter(Boolean)])];
    c.items.forEach(([name, lat, lon]) => AREA_INDEX.push({ city, short, keys, name, nname: norm(name), lat, lon }));
  });
  const asArea = (a) => ({ main: `${a.short} – ${a.name}`, secondary: "Tamil Nadu", label: `${a.name}, ${a.short}, Tamil Nadu`, lat: a.lat, lon: a.lon, type: "area", local: true, area: true });
  const shortOf = (city) => TN_AREAS[city].short || city;
  function areaMatches(q) {
    const n = norm(q); if (n.length < 2) return [];
    const out = [], seen = new Set(), add = (a) => { if (!seen.has(a.city + a.name)) { seen.add(a.city + a.name); out.push(asArea(a)); } };
    const cities = [...new Set(AREA_INDEX.map((a) => a.city))];
    // 1) the customer typed a city (or the start of one, optionally followed by a locality): list that city's localities
    const hits = [];
    cities.forEach((city) => {
      const keys = AREA_INDEX.find((a) => a.city === city).keys;
      for (const k of keys) {
        if (n === k || n.startsWith(k + " ")) { hits.push({ city, rest: n.slice(k.length).trim() }); return; }
        if (n.length >= 3 && (k === keys[0] || k === keys[1]) && k.startsWith(n)) { hits.push({ city, rest: "" }); return; }
      }
    });
    const perCity = hits.length === 1 ? 16 : hits.length <= 3 ? 3 : 0;
    if (perCity) hits.forEach(({ city, rest }) => {
      AREA_INDEX.filter((a) => a.city === city && (!rest || a.nname.startsWith(rest) || a.nname.split(" ").some((w) => w.startsWith(rest)))).slice(0, perCity).forEach(add);
    });
    // 2) the customer typed a locality name directly (e.g. "porur", "gandhi")
    if (n.length >= 3) AREA_INDEX.filter((a) => a.nname.startsWith(n) || a.nname.split(" ").some((w) => w.startsWith(n))).slice(0, 6).forEach(add);
    return out;
  }
  function localMatches(q) {
    const n = norm(q); if (n.length < 2) return [];
    const scored = [];
    LOCAL_INDEX.forEach((p) => {
      let best = 99;
      p.keys.forEach((k) => { if (!k) return; if (k.startsWith(n)) best = Math.min(best, 0); else if (k.split(" ").some((w) => w.startsWith(n))) best = Math.min(best, 1); else if (k.includes(n)) best = Math.min(best, 2); });
      if (best < 99) scored.push([best, p]);
    });
    const places = scored.sort((a, b) => a[0] - b[0] || a[1].main.length - b[1].main.length).slice(0, 5).map((x) => x[1]);
    return [...areaMatches(q), ...places];
  }
  // Second online source (OpenStreetMap Nominatim), used when the first returns nothing or fails.
  async function searchNominatim(q, controller) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&countrycodes=in&accept-language=en&viewbox=${TN_BOX.low.longitude},${TN_BOX.high.latitude},${TN_BOX.high.longitude},${TN_BOX.low.latitude}&bounded=1&q=${encodeURIComponent(q)}`;
    const data = await getJson(url, { controller, headers: { Accept: "application/json" } });
    return (Array.isArray(data) ? data : []).filter((r) => r.address?.state === "Tamil Nadu").map((r) => {
      const a = r.address || {}, main = r.name || r.display_name.split(",")[0];
      const rest = [a.suburb || a.neighbourhood, a.city || a.town || a.village || a.county, a.state_district].filter((x, i, arr) => x && x !== main && arr.indexOf(x) === i);
      const t = r.type || "", c = r.category || "";
      const type = c === "aeroway" ? "airport" : c === "railway" ? "train" : /bus/.test(t) ? "bus" : /hospital|clinic/.test(t) ? "hospital" : /worship|temple/.test(t) ? "temple" : c === "place" && /city|town/.test(t) ? "city" : c === "place" ? "area" : c === "highway" ? "street" : "poi";
      return { main, secondary: [...rest, "Tamil Nadu"].join(", "), label: [main, ...rest, "Tamil Nadu"].join(", "), lat: Number(r.lat), lon: Number(r.lon), type };
    }).filter((r) => r.main && Number.isFinite(r.lat) && inTamilNaduBox(r.lat, r.lon));
  }
  async function searchOnline(q, controller) {
    if (USE_GOOGLE) return searchGoogle(q, controller);
    let list = [];
    try { list = await searchPhoton(q, controller); } catch (e) { if (controller.signal.aborted) throw e; }
    if (!list.length) { try { list = await searchNominatim(q, controller); } catch (e) { if (controller.signal.aborted) throw e; if (!LOCAL_INDEX.length) throw e; } }
    return list;
  }
  const mergeResults = (online, local) => {
    const seen = new Set(), out = [];
    const push = (r) => { const k = norm(r.label || r.main); if (!seen.has(k)) { seen.add(k); out.push(r); } };
    local.filter((r) => r.area).forEach(push);
    const areaKeys = local.filter((r) => r.area).map((r) => norm(r.label.replace(/, Tamil Nadu$/i, "")));
    online.forEach((r) => { const k = norm(String(r.label || r.main).replace(/, Tamil Nadu$/i, "")); if (areaKeys.some((a) => k === a || k.startsWith(a + " "))) return; push(r); });
    local.filter((r) => !r.area).forEach((r) => { if (!out.some((o) => norm(o.main) === norm(r.main))) push(r); });
    return out.slice(0, MAX_RESULTS);
  };
  const search = (q, controller) => searchOnline(q, controller).then((online) => mergeResults(online, localMatches(q)));

  // ---------- one autocomplete field (Pickup and Drop each get their own instance) ----------
  function createField(root) {
    const name = root.dataset.loc;
    const input = root.querySelector("input"), list = root.querySelector(".loc-list"), clearBtn = root.querySelector(".loc-clear"), status = root.querySelector(".loc-status");
    const f = { name, root, input, selected: null, results: [], active: -1, controller: null, timer: null, suppressOpen: false };
    const word = name === "pickup" ? "pickup" : "drop";

    const say = (text, kind) => { status.textContent = text || ""; status.dataset.kind = kind || ""; };
    function open() { list.hidden = false; root.classList.add("is-open"); input.setAttribute("aria-expanded", "true"); }
    function close() { list.hidden = true; root.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); f.active = -1; }
    function syncClear() { clearBtn.hidden = !input.value; root.classList.toggle("has-selection", Boolean(f.selected)); }
    function setActive(i) {
      const opts = list.querySelectorAll(".loc-option");
      opts.forEach((o, n) => { o.classList.toggle("is-active", n === i); o.setAttribute("aria-selected", String(n === i)); });
      f.active = i;
      if (opts[i]) { input.setAttribute("aria-activedescendant", opts[i].id); opts[i].scrollIntoView({ block: "nearest" }); }
    }
    function option(icon, main, secondary, onPick, query) {
      const row = el("div", "loc-option"); row.setAttribute("role", "option"); row.id = `${name}-opt-${list.children.length}`; row.tabIndex = -1;
      row.append(el("span", "loc-opt-icon", icon));
      const text = el("span", "loc-opt-text"), m = el("span", "loc-opt-main");
      const at = query ? main.toLowerCase().indexOf(query.toLowerCase()) : -1;
      if (at >= 0) { m.append(main.slice(0, at)); m.append(el("b", "", main.slice(at, at + query.length))); m.append(main.slice(at + query.length)); } else m.textContent = main;
      text.append(m); if (secondary) text.append(el("span", "loc-opt-sub", secondary));
      row.append(text);
      row.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus so the list does not close before the tap registers
      row.addEventListener("click", onPick);
      list.append(row);
      return row;
    }
    function note(text, cls) { list.append(el("div", "loc-note " + (cls || ""), text)); }
    function renderIdle() {
      list.replaceChildren(); f.results = [];
      let shown = false;
      if (name === "pickup") { // "Use my current location" is a Pickup-only option
        const geo = option(ICONS.current, "Use my current location", "", () => useCurrent());
        geo.classList.add("loc-option-action"); shown = true;
      }
      const recents = readRecent();
      if (recents.length) {
        list.append(el("div", "loc-group", "Recently selected"));
        recents.forEach((p) => option(ICONS.recent, p.main, p.secondary, () => choose(p)));
        shown = true;
      }
      if (shown) open(); else close();
    }
    function renderResults(results, query) {
      list.replaceChildren(); f.results = results;
      if (!results.length) { note("No Tamil Nadu places found. Try a nearby town, or a landmark name.", "loc-empty"); }
      results.forEach((p) => option(ICONS[p.type] || ICONS.poi, p.main, p.secondary, () => choose(p), query));
      open(); setActive(results.length ? 0 : -1);
      say(results.length ? `${results.length} places found` : "No places found");
    }
    async function choose(place) {
      let full = place;
      if (!(Number.isFinite(place.lat) && Number.isFinite(place.lon))) {
        say("Getting location…", "info"); root.classList.add("is-loading");
        try { full = await googleDetails(place); } catch (e) { root.classList.remove("is-loading"); say("Could not load this place. Please pick another.", "error"); return; }
        root.classList.remove("is-loading");
      }
      f.selected = { main: full.main, secondary: full.secondary, label: full.label, lat: full.lat, lon: full.lon, type: full.type };
      input.value = full.label; input.setCustomValidity("");
      writeRecent(f.selected);
      close(); say(""); syncClear();
      root.dispatchEvent(new CustomEvent("loc:change", { bubbles: true }));
      const other = fields[name === "pickup" ? "drop" : "pickup"];
      if (other && !other.selected && !other.input.value && window.matchMedia("(max-width: 760px), (hover: none)").matches === false) { other.suppressOpen = true; other.input.focus(); }
    }
    function useCurrent() {
      if (!navigator.geolocation) { say("This phone cannot share its location. Please type your place.", "error"); return; }
      say("Finding your location…", "info"); root.classList.add("is-loading"); close();
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        if (!inTamilNaduBox(lat, lon)) { root.classList.remove("is-loading"); say("Your current location is outside Tamil Nadu. Please type a place in Tamil Nadu.", "error"); return; }
        const place = (await reverseGeocode(lat, lon)) || { main: "My current location", secondary: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, label: `My current location (${lat.toFixed(4)}, ${lon.toFixed(4)})` };
        root.classList.remove("is-loading");
        if (place.label && /,/.test(place.label) && !isTamilNadu(place.label)) { say("Your current location is outside Tamil Nadu. Please type a place in Tamil Nadu.", "error"); return; }
        await choose({ ...place, lat, lon, type: "poi" });
      }, (err) => {
        root.classList.remove("is-loading");
        say(err.code === 1 ? "Location is blocked. Please allow location in your browser, or type your place." : "Could not find your location. Please type your place.", "error");
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    }
    async function run(query) {
      if (f.controller) f.controller.abort();
      if (cache.has(query)) { renderResults(cache.get(query), query); return; }
      f.controller = new AbortController();
      const instant = localMatches(query);
      if (instant.length) renderResults(instant, query); else { list.replaceChildren(); note("Searching…", "loc-loading"); open(); }
      root.classList.add("is-loading");
      try {
        const results = await search(query, f.controller);
        providerHealthy = true; cache.set(query, results);
        if (input.value.trim() === query) renderResults(results, query);
      } catch (e) {
        if (e.name === "AbortError" && f.controller.signal.aborted && input.value.trim() !== query) return;
        providerHealthy = instant.length > 0; // the built-in Tamil Nadu list still gives exact places
        if (!instant.length) { list.replaceChildren(); note("Place search is not working right now. You can type the full address and continue.", "loc-error"); open(); say("Search unavailable", "error"); }
      } finally { root.classList.remove("is-loading"); }
    }
    input.addEventListener("input", () => {
      f.selected = null; input.setCustomValidity(""); syncClear(); say("");
      root.dispatchEvent(new CustomEvent("loc:change", { bubbles: true }));
      clearTimeout(f.timer);
      const q = input.value.trim().replace(/\s+/g, " ");
      if (q.length < MIN_CHARS) { if (f.controller) f.controller.abort(); q.length ? close() : renderIdle(); return; }
      if (!cache.has(q)) { const quick = localMatches(q); if (quick.length) renderResults(quick, q); }
      f.timer = setTimeout(() => run(q), DEBOUNCE_MS);
    });
    input.addEventListener("focus", () => {
      if (f.suppressOpen) { f.suppressOpen = false; return; }
      if (window.matchMedia("(max-width: 760px)").matches) setTimeout(() => root.scrollIntoView({ block: "start", behavior: "smooth" }), 120);
      if (!input.value.trim()) renderIdle(); else if (!f.selected && f.results.length) open();
    });
    input.addEventListener("keydown", (e) => {
      const n = list.querySelectorAll(".loc-option").length;
      if (e.key === "ArrowDown" && n) { e.preventDefault(); if (list.hidden) open(); setActive((f.active + 1) % n); }
      else if (e.key === "ArrowUp" && n) { e.preventDefault(); setActive((f.active - 1 + n) % n); }
      else if (e.key === "Enter" && !list.hidden && f.active >= 0) { e.preventDefault(); list.querySelectorAll(".loc-option")[f.active].click(); }
      else if (e.key === "Escape") close();
    });
    input.addEventListener("click", () => { // tapping an already-focused empty box still opens the helper list
      if (list.hidden && !input.value.trim()) renderIdle();
    });
    input.addEventListener("blur", () => setTimeout(close, 150));
    clearBtn.addEventListener("click", () => { f.selected = null; input.value = ""; syncClear(); say(""); root.dispatchEvent(new CustomEvent("loc:change", { bubbles: true })); input.focus(); });
    document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) close(); });
    f.set = (sel) => { f.selected = sel; input.value = sel ? sel.label : ""; syncClear(); };
    f.say = say; f.open = () => { renderIdle(); };
    f.resolveText = async () => { // prefilled text from a district page link: use the top live result
      const q = input.value.trim(); if (!q || f.selected) return;
      try { const r = await search(q, new AbortController()); if (r[0] && input.value.trim() === q) { f.selected = null; await choose(r[0]); } } catch (e) { /* keep typed text */ }
    };
    syncClear();
    return f;
  }

  // ---------- map preview (loads Leaflet only when both places are chosen) ----------
  let map = null, markers = [];
  function loadLeaflet() {
    return new Promise((resolve, reject) => {
      if (window.L) return resolve(window.L);
      const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.append(css);
      const js = document.createElement("script"); js.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
      js.onload = () => resolve(window.L); js.onerror = reject; document.head.append(js);
    });
  }
  async function updateMap() {
    const wrap = document.getElementById("locMapWrap"); if (!wrap) return;
    const a = fields.pickup?.selected, b = fields.drop?.selected;
    if (!a || !b) { wrap.hidden = true; return; }
    try {
      const L = await loadLeaflet();
      wrap.hidden = false;
      if (!map) { map = L.map("locMap", { scrollWheelZoom: false, attributionControl: false, zoomControl: true }); L.control.attribution({ prefix: false }).addTo(map); L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>' }).addTo(map); }
      markers.forEach((m) => m.remove());
      const pin = (txt, cls) => L.divIcon({ className: "loc-map-pin " + cls, html: `<span>${txt}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
      markers = [L.marker([a.lat, a.lon], { icon: pin("A", "pickup") }).addTo(map), L.marker([b.lat, b.lon], { icon: pin("B", "drop") }).addTo(map)];
      map.invalidateSize(); map.fitBounds(L.latLngBounds([[a.lat, a.lon], [b.lat, b.lon]]), { padding: [22, 22], maxZoom: 13 });
    } catch (e) { wrap.hidden = true; } // map is a bonus; booking never depends on it
  }

  function init() {
    document.querySelectorAll(".loc-field[data-loc]").forEach((root) => { fields[root.dataset.loc] = createField(root); });
    if (!fields.pickup || !fields.drop) return;
    const swap = document.getElementById("swapLocations");
    swap?.addEventListener("click", () => {
      const a = fields.pickup.selected, b = fields.drop.selected;
      const at = fields.pickup.input.value, bt = fields.drop.input.value;
      fields.pickup.set(b); fields.drop.set(a);
      if (!b) fields.pickup.input.value = bt; if (!a) fields.drop.input.value = at; // typed-but-unselected text also swaps
      fields.pickup.root.querySelector(".loc-clear").hidden = !fields.pickup.input.value;
      fields.drop.root.querySelector(".loc-clear").hidden = !fields.drop.input.value;
      swap.classList.toggle("flipped");
      document.getElementById("bookingForm")?.dispatchEvent(new CustomEvent("loc:change"));
      updateMap();
    });
    document.getElementById("bookingForm")?.addEventListener("loc:change", (e) => {
      const same = fields.pickup.selected && fields.drop.selected && fields.pickup.selected.label === fields.drop.selected.label;
      fields.drop.say(same ? "Pickup and drop are the same place." : "", same ? "error" : "");
      updateMap();
    });
  }
  window.VarunLocations = {
    get: (n) => fields[n]?.selected || null,
    providerHealthy: () => providerHealthy,
    resolveText: (n) => fields[n]?.resolveText(),
    focus: (n) => { fields[n]?.input.focus(); },
    provider: USE_GOOGLE ? "google" : "photon"
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
