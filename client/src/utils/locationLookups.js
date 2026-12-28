/**
 * @fileoverview Shared location lookup utilities (Ghana Regions, Ghana Cities, World Countries)
 * used consistently across Customer Setup, Supplier Setup, and Excel templates.
 */

export const GHANA_REGIONS = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
];

export const GHANA_CITIES_FALLBACK = [
  "Aboso",
  "Aburi",
  "Accra",
  "Adenta",
  "Aflao",
  "Agogo",
  "Agona Swedru",
  "Akatsi",
  "Akim Oda",
  "Akim Swedru",
  "Akropong",
  "Akwatia",
  "Anloga",
  "Apam",
  "Asamankese",
  "Ashaiman",
  "Assin Foso",
  "Atebubu",
  "Axim",
  "Bawku",
  "Bechem",
  "Begoro",
  "Bekwai",
  "Berekum",
  "Bibiani",
  "Bimbilla",
  "Bogoso",
  "Bolgatanga",
  "Cape Coast",
  "Dambai",
  "Damongo",
  "Dansoman",
  "Dome",
  "Dormaa Ahenkro",
  "Duayaw-Nkwanta",
  "Dunkwa-on-Offin",
  "East Legon",
  "Ejura",
  "Elmina",
  "Enchi",
  "Gbawe",
  "Goaso",
  "Ho",
  "Hohoe",
  "Japekrom",
  "Jirapa",
  "Kaneshie",
  "Kasoa",
  "Keta",
  "Kete Krachi",
  "Kibi",
  "Kintampo",
  "Koforidua",
  "Konongo",
  "Kpando",
  "Kpandae",
  "Kumasi",
  "Lapaz",
  "Lawra",
  "Legon",
  "Madina",
  "Mampong",
  "Mankessim",
  "Mpraeso",
  "Mumford",
  "Nalerigu",
  "Navrongo",
  "Nkawkaw",
  "Nkoranza",
  "Nsawam",
  "Nungua",
  "Obuasi",
  "Odumase Krobo",
  "Offinso",
  "Prestea",
  "Salaga",
  "Saltpond",
  "Savelugu",
  "Sefwi Wiawso",
  "Sekondi",
  "Sekondi-Takoradi",
  "Sogakope",
  "Somanya",
  "Spintex",
  "Suhum",
  "Sunyani",
  "Tafo",
  "Takoradi",
  "Tamale",
  "Tarkwa",
  "Techiman",
  "Tema",
  "Teshie",
  "Tumu",
  "Wa",
  "Wenchi",
  "Winneba",
  "Yendi",
  "Zebilla",
];

const FALLBACK_COUNTRIES = [
  "Ghana",
  "Nigeria",
  "United States",
  "United Kingdom",
  "Canada",
  "China",
  "Germany",
  "India",
  "South Africa",
  "Kenya",
  "United Arab Emirates",
  "France",
  "Italy",
  "Japan",
  "Netherlands",
  "Australia",
  "Brazil",
];

let cachedApiCities = null;
let cachedCountries = null;

/**
 * Fetches Ghana cities from Sales Setup (/sales/cities) merged with the
 * Ghana Cities API and the comprehensive 16-region Ghana cities list.
 */
export async function fetchGhanaCities(apiClient = null) {
  const merged = new Set(GHANA_CITIES_FALLBACK);

  const tasks = [];

  if (apiClient) {
    tasks.push(
      apiClient
        .get("/sales/cities")
        .then((res) => {
          const items = Array.isArray(res?.data?.items) ? res.data.items : [];
          items
            .filter((c) => c.is_active !== 0 && c.is_active !== false)
            .forEach((c) => {
              const name = String(c.city_name || "").trim();
              if (name && name.toLowerCase() !== "home") merged.add(name);
            });
        })
        .catch(() => null),
    );
  }

  if (Array.isArray(cachedApiCities) && cachedApiCities.length > 0) {
    cachedApiCities.forEach((c) => merged.add(c));
  } else {
    tasks.push(
      fetch("https://countriesnow.space/api/v0.1/countries/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: "ghana" }),
      })
        .then((r) => (r && r.ok ? r.json() : null))
        .then((json) => {
          if (!json?.error && Array.isArray(json?.data) && json.data.length > 0) {
            const clean = json.data
              .map((c) => String(c || "").trim())
              .filter((c) => c && c.toLowerCase() !== "home");
            cachedApiCities = clean;
            clean.forEach((c) => merged.add(c));
          }
        })
        .catch(() => null),
    );
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }

  return Array.from(merged).sort((a, b) => a.localeCompare(b));
}

/**
 * Fetches all world countries from countriesnow.space ISO API with fallback
 * to mledoze/countries and a local fallback list.
 */
export async function fetchWorldCountries() {
  if (Array.isArray(cachedCountries) && cachedCountries.length > 0) {
    return cachedCountries;
  }

  try {
    const resp = await fetch("https://countriesnow.space/api/v0.1/countries/iso");
    if (resp && resp.ok) {
      const json = await resp.json().catch(() => null);
      if (!json?.error && Array.isArray(json?.data) && json.data.length > 0) {
        const list = json.data
          .map((c) => String(c?.name || "").trim())
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b));
        if (list.length > 0) {
          cachedCountries = list;
          return list;
        }
      }
    }
  } catch {
    // try secondary source
  }

  try {
    const resp = await fetch(
      "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
    );
    if (resp && resp.ok) {
      const data = await resp.json().catch(() => null);
      if (Array.isArray(data) && data.length > 0) {
        const list = data
          .map((c) =>
            String(c?.name?.common || c?.name?.official || "").trim(),
          )
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b));
        if (list.length > 0) {
          cachedCountries = list;
          return list;
        }
      }
    }
  } catch {
    // fallback below
  }

  return FALLBACK_COUNTRIES.slice().sort((a, b) => a.localeCompare(b));
}
