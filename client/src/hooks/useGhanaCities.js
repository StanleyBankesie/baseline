/**
 * @file useGhanaCities.js
 * @description Hook to fetch a comprehensive list of cities in Ghana.
 */

import { useState, useEffect } from "react";
import { api } from "../api/client";
import {
  GHANA_CITIES_FALLBACK,
  fetchGhanaCities,
} from "../utils/locationLookups";

/**
 * Hook for retrieving a list of cities in Ghana.
 * Merges Sales Setup cities, Ghana Cities API, and the full 16-region Ghana cities list.
 */
export function useGhanaCities() {
  const [cities, setCities] = useState(GHANA_CITIES_FALLBACK);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchGhanaCities(api)
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setCities(list);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to fetch Ghana cities");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { cities, loading, error };
}
