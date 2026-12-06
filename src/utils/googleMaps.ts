/**
 * Google Maps & OpenStreetMap Geocoding & Distance Utilities for Insta Token
 */

// Popular City & Locality Coordinate Fallback Cache for instant lookup
export const KNOWN_CITIES: Record<string, { lat: number; lng: number; name: string }> = {
  // Bengaluru
  'koramangala': { lat: 12.9352, lng: 77.6244, name: 'Koramangala, Bengaluru' },
  'hsr': { lat: 12.9081, lng: 77.6476, name: 'HSR Layout, Bengaluru' },
  'hsr layout': { lat: 12.9081, lng: 77.6476, name: 'HSR Layout, Bengaluru' },
  'indiranagar': { lat: 12.9784, lng: 77.6408, name: 'Indiranagar, Bengaluru' },
  'jayanagar': { lat: 12.9258, lng: 77.5933, name: 'Jayanagar, Bengaluru' },
  'whitefield': { lat: 12.9698, lng: 77.7499, name: 'Whitefield, Bengaluru' },
  'marathahalli': { lat: 12.9591, lng: 77.6974, name: 'Marathahalli, Bengaluru' },
  'electronic city': { lat: 12.8452, lng: 77.6602, name: 'Electronic City, Bengaluru' },
  'bengaluru': { lat: 12.9716, lng: 77.5946, name: 'Bengaluru, Karnataka' },
  'bangalore': { lat: 12.9716, lng: 77.5946, name: 'Bengaluru, Karnataka' },
  
  // Hyderabad & Telangana
  'karimnagar': { lat: 18.4386, lng: 79.1288, name: 'Karimnagar, Telangana' },
  'choppadandi': { lat: 18.5772, lng: 79.1764, name: 'Choppadandi, Karimnagar' },
  'gachibowli': { lat: 17.4401, lng: 78.3489, name: 'Gachibowli, Hyderabad' },
  'madhapur': { lat: 17.4483, lng: 78.3915, name: 'Madhapur, Hyderabad' },
  'hitec city': { lat: 17.4474, lng: 78.3762, name: 'HITEC City, Hyderabad' },
  'jubilee hills': { lat: 17.4319, lng: 78.4073, name: 'Jubilee Hills, Hyderabad' },
  'banjara hills': { lat: 17.4156, lng: 78.4350, name: 'Banjara Hills, Hyderabad' },
  'kukatpally': { lat: 17.4938, lng: 78.3999, name: 'Kukatpally, Hyderabad' },
  'chaitanyapuri': { lat: 17.3679, lng: 78.5349, name: 'Chaitanyapuri, Hyderabad' },
  'chaithanpuri': { lat: 17.3679, lng: 78.5349, name: 'Chaitanyapuri, Hyderabad' },
  'secunderabad': { lat: 17.4399, lng: 78.4983, name: 'Secunderabad, Telangana' },
  'hyderabad': { lat: 17.3850, lng: 78.4867, name: 'Hyderabad, Telangana' },
  'khammam': { lat: 17.2473, lng: 80.1514, name: 'Khammam, Telangana' },
  'warangal': { lat: 17.9689, lng: 79.5941, name: 'Warangal, Telangana' },
  'hanamkonda': { lat: 18.0135, lng: 79.5540, name: 'Hanamkonda, Warangal' },
  'nizamabad': { lat: 18.6725, lng: 78.0941, name: 'Nizamabad, Telangana' },
  'nalgonda': { lat: 17.0575, lng: 79.2690, name: 'Nalgonda, Telangana' },
  'mahbubnagar': { lat: 16.7488, lng: 78.0035, name: 'Mahbubnagar, Telangana' },
  'siddipet': { lat: 18.1018, lng: 78.8520, name: 'Siddipet, Telangana' },
  'adilabad': { lat: 19.6641, lng: 78.5320, name: 'Adilabad, Telangana' },
  'suryapet': { lat: 17.1314, lng: 79.6336, name: 'Suryapet, Telangana' },
  'miryalaguda': { lat: 16.8722, lng: 79.5661, name: 'Miryalaguda, Telangana' },
  'mancherial': { lat: 18.8756, lng: 79.4591, name: 'Mancherial, Telangana' },
  
  // Andhra Pradesh
  'kurnool': { lat: 15.8281, lng: 78.0373, name: 'Kurnool, Andhra Pradesh' },
  'karnool': { lat: 15.8281, lng: 78.0373, name: 'Kurnool, Andhra Pradesh' },
  'adoni': { lat: 15.6279, lng: 77.2750, name: 'Adoni, Kurnool, Andhra Pradesh' },
  'nandyal': { lat: 15.4777, lng: 78.4836, name: 'Nandyal, Andhra Pradesh' },
  'tirupati': { lat: 13.6288, lng: 79.4192, name: 'Tirupati, Andhra Pradesh' },
  'nellore': { lat: 14.4426, lng: 79.9865, name: 'Nellore, Andhra Pradesh' },
  'kadapa': { lat: 14.4673, lng: 78.8242, name: 'Kadapa, Andhra Pradesh' },
  'anantapur': { lat: 14.6819, lng: 77.6006, name: 'Anantapur, Andhra Pradesh' },
  'rajahmundry': { lat: 17.0005, lng: 81.8040, name: 'Rajahmundry, Andhra Pradesh' },
  'kakinada': { lat: 16.9891, lng: 82.2475, name: 'Kakinada, Andhra Pradesh' },
  'eluru': { lat: 16.7107, lng: 81.0952, name: 'Eluru, Andhra Pradesh' },
  'ongole': { lat: 15.5057, lng: 80.0499, name: 'Ongole, Andhra Pradesh' },
  'vijayawada': { lat: 16.5062, lng: 80.6480, name: 'Vijayawada, Andhra Pradesh' },
  'iti road': { lat: 16.5062, lng: 80.6480, name: 'ITI Road, Vijayawada' },
  'guntur': { lat: 16.3067, lng: 80.4365, name: 'Guntur, Andhra Pradesh' },
  'visakhapatnam': { lat: 17.6868, lng: 83.2185, name: 'Visakhapatnam, Andhra Pradesh' },
  'vizag': { lat: 17.6868, lng: 83.2185, name: 'Visakhapatnam, Andhra Pradesh' },
  'ram nagar': { lat: 17.7230, lng: 83.3012, name: 'Ram Nagar, Visakhapatnam' },
  
  // Other Major Metros
  'chennai': { lat: 13.0827, lng: 80.2707, name: 'Chennai, Tamil Nadu' },
  'mumbai': { lat: 19.0760, lng: 72.8777, name: 'Mumbai, Maharashtra' },
  'delhi': { lat: 28.7041, lng: 77.1025, name: 'New Delhi, Delhi' },
  'pune': { lat: 18.5204, lng: 73.8567, name: 'Pune, Maharashtra' }
};

/**
 * Calculates straight-line and driving-adjusted distance (in KM) between two coordinates
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 5.0; // fallback reasonable distance

  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightDistance = R * c;
  
  // Apply 1.22x road routing winding factor for realistic driving distance
  const roadEstimate = straightDistance * 1.22;
  return Math.round(roadEstimate * 10) / 10;
}

export interface ReverseGeocodeDetails {
  address: string;
  city: string;
  state: string;
  area: string;
  nearbyArea?: string;
  district?: string;
  mandal?: string;
  village?: string;
  houseNumber?: string;
  street?: string;
  streetNumber?: string;
  pinCode: string;
  country: string;
  lat: number;
  lng: number;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
  city?: string;
  state?: string;
  district?: string;
  mandal?: string;
  village?: string;
  area?: string;
  pinCode?: string;
  country?: string;
}

function extractGoogleAddressComponents(result: any, lat: number, lng: number): ReverseGeocodeDetails {
  const comps: any[] = result.address_components || [];
  const getComp = (...types: string[]): string => {
    for (const type of types) {
      const match = comps.find((c: any) => c.types && c.types.includes(type));
      if (match) return match.long_name || match.short_name || '';
    }
    return '';
  };

  const houseNumber = getComp('premise', 'subpremise', 'street_number');
  const streetNumber = getComp('street_number');
  const street = getComp('route');
  const pinCode = getComp('postal_code');
  const state = getComp('administrative_area_level_1');
  const rawDistrict = getComp('administrative_area_level_2');
  const rawMandal = getComp('administrative_area_level_3');
  const city = getComp('locality', 'postal_town') || rawDistrict;
  
  const sub1 = getComp('sublocality_level_1');
  const sub2 = getComp('sublocality_level_2');
  const sub = getComp('sublocality');
  const neighborhood = getComp('neighborhood');
  const pointOfInterest = getComp('point_of_interest', 'landmark');
  const route = getComp('route');

  const area = sub1 || sub || neighborhood || route || '';
  const nearbyArea = [pointOfInterest, sub2, neighborhood].find(v => v && v.toLowerCase() !== area.toLowerCase()) || '';

  const district = rawDistrict || city;
  const mandal = rawMandal || sub1 || '';
  const village = sub2 || getComp('locality') || area || '';

  const country = getComp('country') || 'India';
  const address = result.formatted_address || '';

  return {
    address,
    city,
    state,
    area,
    nearbyArea,
    district,
    mandal,
    village,
    houseNumber,
    street,
    streetNumber,
    pinCode,
    country,
    lat,
    lng
  };
}

function extractNominatimAddressComponents(data: any, lat: number, lng: number): ReverseGeocodeDetails {
  const a = data.address || {};
  const houseNumber = a.house_number || a.building || a.house_name || '';
  const streetNumber = a.house_number || '';
  const street = a.road || a.pedestrian || a.footway || '';
  const pinCode = a.postcode || '';
  const state = a.state || '';
  const city = a.city || a.town || a.village || a.state_district || a.county || '';
  
  const suburb = a.suburb || a.city_district || '';
  const neighbourhood = a.neighbourhood || a.quarter || '';
  const residential = a.residential || '';
  const hamlet = a.hamlet || '';
  const amenityOrLandmark = a.amenity || a.commercial || a.retail || '';

  const area = neighbourhood || suburb || residential || hamlet || street || '';
  const nearbyArea = [amenityOrLandmark, residential, hamlet, suburb]
    .find(v => v && v.toLowerCase() !== area.toLowerCase()) || '';

  const rawCounty = a.county || '';
  const district = a.state_district || (!rawCounty.toLowerCase().includes('mandal') && !rawCounty.toLowerCase().includes('taluk') ? rawCounty : '') || city || '';
  const mandal = a.subdistrict || a.municipality || a.taluk || (rawCounty.toLowerCase().includes('mandal') || rawCounty.toLowerCase().includes('taluk') ? rawCounty : '') || suburb || '';
  const village = a.village || hamlet || a.town || a.city || area || '';

  const country = a.country || 'India';
  const address = data.display_name || '';

  return {
    address,
    city,
    state,
    area,
    nearbyArea,
    district,
    mandal,
    village,
    houseNumber,
    street,
    streetNumber,
    pinCode,
    country,
    lat,
    lng
  };
}

function extractBigDataCloudComponents(data: any, lat: number, lng: number): ReverseGeocodeDetails {
  const pinCode = data.postcode || '';
  const state = data.principalSubdivision || '';
  const city = data.city || data.locality || '';
  const area = data.locality || '';
  const country = data.countryName || 'India';
  const address = [area, city, state, pinCode, country].filter(Boolean).join(', ');

  return {
    address,
    city,
    state,
    area,
    district: city,
    mandal: area,
    village: area,
    pinCode,
    country,
    lat,
    lng
  };
}

function getKnownCityFallback(lat: number, lng: number): ReverseGeocodeDetails {
  let minDistance = Infinity;
  let closestCity = { lat: 12.9348, lng: 77.6189, name: 'Koramangala, Bengaluru' };

  for (const item of Object.values(KNOWN_CITIES)) {
    const dist = calculateDistanceKm(lat, lng, item.lat, item.lng);
    if (dist < minDistance) {
      minDistance = dist;
      closestCity = item;
    }
  }

  const parts = closestCity.name.split(',');
  const area = parts[0]?.trim() || 'Koramangala';

  let state = 'Karnataka';
  let district = 'Bengaluru Urban';
  let mandal = 'Bengaluru South';
  let village = area;

  if (closestCity.name.includes('Karimnagar')) {
    state = 'Telangana';
    district = 'Karimnagar';
    mandal = closestCity.name.includes('Choppadandi') ? 'Choppadandi' : 'Karimnagar Mandal';
    village = closestCity.name.includes('Choppadandi') ? 'Choppadandi Village' : 'Karimnagar City';
  } else if (closestCity.name.includes('Warangal') || closestCity.name.includes('Hanamkonda')) {
    state = 'Telangana';
    district = 'Warangal';
    mandal = closestCity.name.includes('Hanamkonda') ? 'Hanamkonda' : 'Warangal Mandal';
    village = area;
  } else if (closestCity.name.includes('Hyderabad') || closestCity.name.includes('Gachibowli') || closestCity.name.includes('Madhapur')) {
    state = 'Telangana';
    district = 'Hyderabad';
    mandal = 'Serilingampally';
    village = area;
  } else if (closestCity.name.includes('Vijayawada')) {
    state = 'Andhra Pradesh';
    district = 'Krishna';
    mandal = 'Vijayawada Urban';
    village = area;
  } else if (closestCity.name.includes('Visakhapatnam')) {
    state = 'Andhra Pradesh';
    district = 'Visakhapatnam';
    mandal = 'Visakhapatnam Urban';
    village = area;
  } else if (closestCity.name.includes('Chennai')) {
    state = 'Tamil Nadu';
    district = 'Chennai';
    mandal = 'Chennai';
    village = area;
  }

  return {
    address: closestCity.name,
    city: district,
    state,
    area,
    district,
    mandal,
    village,
    pinCode: '500001',
    country: 'India',
    lat,
    lng
  };
}

/**
 * Geocodes an address or city query using Google Geocoding API / Nominatim / offline cache
 */
export async function geocodeLocation(
  query: string,
  apiKey?: string
): Promise<GeocodeResult | null> {
  if (!query || !query.trim()) return null;
  const cleanQuery = query.trim().toLowerCase();
  
  // 1. Check known cities/localities first for instant responsiveness
  if (cleanQuery.length >= 3) {
    for (const [key, val] of Object.entries(KNOWN_CITIES)) {
      if (cleanQuery.includes(key) || (cleanQuery.length >= 4 && key.includes(cleanQuery))) {
        const parts = val.name.split(',').map(p => p.trim());
        const lowerVal = val.name.toLowerCase();
        const inferredState =
          lowerVal.includes('andhra pradesh') || lowerVal.includes('vijayawada') || lowerVal.includes('visakhapatnam') || lowerVal.includes('kurnool')
            ? 'Andhra Pradesh'
            : lowerVal.includes('telangana') || lowerVal.includes('hyderabad') || lowerVal.includes('karimnagar') || lowerVal.includes('warangal')
              ? 'Telangana'
              : lowerVal.includes('tamil nadu') || lowerVal.includes('chennai')
                ? 'Tamil Nadu'
                : lowerVal.includes('maharashtra') || lowerVal.includes('mumbai') || lowerVal.includes('pune')
                  ? 'Maharashtra'
                  : lowerVal.includes('delhi')
                    ? 'Delhi'
                    : 'Karnataka';
        return {
          lat: val.lat,
          lng: val.lng,
          formattedAddress: val.name,
          area: parts[0] || val.name,
          city: parts[1] && !['andhra pradesh', 'telangana', 'karnataka', 'tamil nadu', 'maharashtra', 'delhi'].includes(parts[1].toLowerCase()) ? parts[1] : (parts[0] || 'Bengaluru'),
          state: inferredState,
          country: 'India'
        };
      }
    }
  }

  // 2. Try Backend API Proxy first (avoids CORS / key restrictions in browser)
  try {
    const proxyRes = await fetch(`/api/geocode?query=${encodeURIComponent(query)}`);
    if (proxyRes.ok) {
      const proxyData = await proxyRes.json();
      if (proxyData.success && proxyData.result) {
        const first = proxyData.result;
        const location = first.geometry?.location || { lat: 12.9348, lng: 77.6189 };
        const details = extractGoogleAddressComponents(first, location.lat, location.lng);
        return {
          lat: location.lat,
          lng: location.lng,
          formattedAddress: details.address,
          city: details.city,
          district: details.district,
          mandal: details.mandal,
          village: details.village,
          state: details.state,
          area: details.area,
          pinCode: details.pinCode,
          country: details.country
        };
      }
    }
  } catch (err) {
    // Continue to direct Google API
  }

  // 3. Direct Google Geocoding API if key provided
  const key = apiKey || (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY;
  if (key && key !== 'YOUR_GOOGLE_MAPS_KEY') {
    try {
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${key}`
      );
      const data = await response.json();
      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const first = data.results[0];
        const location = first.geometry.location;
        const details = extractGoogleAddressComponents(first, location.lat, location.lng);
        return {
          lat: location.lat,
          lng: location.lng,
          formattedAddress: details.address,
          city: details.city,
          district: details.district,
          mandal: details.mandal,
          village: details.village,
          state: details.state,
          area: details.area,
          pinCode: details.pinCode,
          country: details.country
        };
      }
    } catch (err) {
      console.warn('Google Geocoding API error:', err);
    }
  }

  // 4. Free OpenStreetMap Nominatim Geocoding API
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&addressdetails=1`,
      { headers: { 'Accept-Language': 'en' } }
    );
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const item = data[0];
      const parsed = extractNominatimAddressComponents(item, parseFloat(item.lat), parseFloat(item.lon));
      return {
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
        formattedAddress: parsed.address,
        city: parsed.city,
        district: parsed.district,
        mandal: parsed.mandal,
        village: parsed.village,
        state: parsed.state,
        area: parsed.area,
        pinCode: parsed.pinCode,
        country: parsed.country
      };
    }
  } catch (e) {
    // Network or CORS fallback
  }

  // 5. Fallback coordinates without fabricating an unrelated city/state name
  return {
    lat: 12.9352,
    lng: 77.6244,
    formattedAddress: query,
    city: '',
    state: '',
    area: '',
    pinCode: '',
    country: 'India'
  };
}

/**
 * Detailed reverse geocoding to full address, city, state, area, pincode, coordinates
 */
export async function reverseGeocodeAddressDetails(
  lat: number,
  lng: number,
  apiKey?: string
): Promise<ReverseGeocodeDetails> {
  // 1. Try Backend API Proxy first (cleanest, reliable, no browser restriction)
  try {
    const proxyRes = await fetch(`/api/reverse-geocode?lat=${lat}&lng=${lng}`);
    if (proxyRes.ok) {
      const proxyData = await proxyRes.json();
      if (proxyData.success && proxyData.result) {
        return extractGoogleAddressComponents(proxyData.result, lat, lng);
      }
      if (proxyData.success && proxyData.nominatim) {
        return extractNominatimAddressComponents(proxyData.nominatim, lat, lng);
      }
    }
  } catch (err) {
    // Continue to direct Google API
  }

  // 2. Direct Google Geocoding API if key available
  const key = apiKey || (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY;
  if (key && key !== 'YOUR_GOOGLE_MAPS_KEY') {
    try {
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${key}`
      );
      const data = await response.json();
      if (data.status === 'OK' && data.results && data.results.length > 0) {
        return extractGoogleAddressComponents(data.results[0], lat, lng);
      }
    } catch (err) {
      console.warn('Google Reverse Geocoding error:', err);
    }
  }

  // 3. OpenStreetMap Nominatim Reverse Geocoding (Rapido/Uber style detailed address)
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { 'User-Agent': 'InstaToken-Healthcare-App/1.0', 'Accept-Language': 'en' } }
    );
    const data = await res.json();
    if (data && (data.address || data.display_name)) {
      return extractNominatimAddressComponents(data, lat, lng);
    }
  } catch (e) {
    // Fallback to next provider
  }

  // 4. BigDataCloud Client Reverse Geocoding
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    );
    const data = await res.json();
    if (data && (data.city || data.locality || data.principalSubdivision)) {
      return extractBigDataCloudComponents(data, lat, lng);
    }
  } catch (e) {
    // Fallback to closest centroid
  }

  // 5. Fallback: Closest centroid from KNOWN_CITIES
  return getKnownCityFallback(lat, lng);
}

/**
 * Formats a ReverseGeocodeDetails object into Rapido / Uber style full location
 * (Street, Door/House No, Area, Mandal, Village, District, City, State, Pincode)
 */
export function formatUberRapidoAddress(details: ReverseGeocodeDetails): string {
  const parts: string[] = [];
  const house = details.houseNumber || details.streetNumber || '';
  const street = details.street || '';
  if (house && street) {
    parts.push(`${house}, ${street}`);
  } else if (house || street) {
    parts.push(house || street);
  }

  if (details.area && !parts.some(p => p.toLowerCase().includes(details.area!.toLowerCase()))) {
    parts.push(details.area);
  }

  if (details.nearbyArea && !parts.some(p => p.toLowerCase().includes(details.nearbyArea!.toLowerCase()))) {
    parts.push(details.nearbyArea);
  }

  if (details.village && !parts.some(p => p.toLowerCase().includes(details.village!.toLowerCase()))) {
    parts.push(details.village);
  }

  if (details.city && !parts.some(p => p.toLowerCase().includes(details.city!.toLowerCase()))) {
    parts.push(details.city);
  }

  if (details.mandal && !parts.some(p => p.toLowerCase().includes(details.mandal!.toLowerCase()))) {
    parts.push(details.mandal.toLowerCase().includes('mandal') ? details.mandal : `${details.mandal} Mandal`);
  }

  if (details.district && !parts.some(p => p.toLowerCase().includes(details.district!.toLowerCase()))) {
    parts.push(details.district.toLowerCase().includes('district') ? details.district : `${details.district} District`);
  }

  if (details.state) {
    parts.push(details.pinCode ? `${details.state} - ${details.pinCode}` : details.state);
  } else if (details.pinCode) {
    parts.push(details.pinCode);
  }

  const structured = parts.filter(Boolean).join(', ');
  if (structured.length >= 6) return structured;

  if (details.address && details.address.includes(',')) {
    return details.address.replace(/,\s*India$/i, '').trim();
  }
  return structured || details.city || 'Current Location';
}

/**
 * Reverse geocodes coordinates to full Rapido / Uber style detailed location
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
  apiKey?: string
): Promise<string> {
  const details = await reverseGeocodeAddressDetails(lat, lng, apiKey);
  const formatted = formatUberRapidoAddress(details);
  if (formatted && formatted.length > 5) {
    return formatted;
  }
  if (details.address) return details.address;
  if (details.area && details.city) return `${details.area}, ${details.city}`;
  if (details.city) return `${details.city}, ${details.state}`;
  return "Current Location";
}
