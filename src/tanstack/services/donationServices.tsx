import { requestJson } from './authServices';

export type DonationInput = {
  foodType: string;
  itemName: string;
  quantity: number;
  expiryWindow: string;
  pickupLocation: string;
  photoUrl?: string | null;
  description?: string;
};

export type DonationStatus =
  | 'Verified'
  | 'Pending Pickup'
  | 'Completed'
  | 'Expired';

export type PickupCoordinates = {
  lat: number;
  lng: number;
};

export type LocationSuggestion = {
  label: string;
  lat: number;
  lng: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function getLocationSuggestions(
  response: unknown,
): LocationSuggestion[] {
  const candidates = Array.isArray(response)
    ? response
    : isRecord(response) && Array.isArray(response.locations)
    ? response.locations
    : [];

  return candidates.flatMap(value => {
    if (!isRecord(value)) {
      return [];
    }
    const label = value.label;
    const lat = value.lat;
    const lng = value.lng;
    return typeof label === 'string' &&
      label.trim() &&
      typeof lat === 'number' &&
      Number.isFinite(lat) &&
      typeof lng === 'number' &&
      Number.isFinite(lng)
      ? [{ label: label.trim(), lat, lng }]
      : [];
  });
}

function updateDonationStatus(
  token: string,
  donationId: string,
  status: DonationStatus,
): Promise<unknown> {
  return requestJson(`/api/donations/${encodeURIComponent(donationId)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
}

export const donationService = {
  getNearbyRequests: (token?: string): Promise<unknown> =>
    requestJson('/api/donations/nearby', {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }),

  acceptNearbyRequest: (token: string, donationId: string): Promise<unknown> =>
    updateDonationStatus(token, donationId, 'Pending Pickup'),

  updateDonationStatus,

  getAllDonations: (token: string): Promise<unknown> =>
    requestJson('/api/donations/all', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  getDonationsByDonor: (token: string, donorId: string): Promise<unknown> =>
    requestJson(`/api/donations/donor/${encodeURIComponent(donorId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),

  postDonation: (
    token: string,
    donation: DonationInput,
  ): Promise<unknown> =>
    requestJson('/api/donations/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...donation,
        quantity: String(donation.quantity),
      }),
    }),

  suggestLocations: (
    query: string,
    signal?: AbortSignal,
  ): Promise<unknown> =>
    requestJson(
      `/api/donations/locations/suggest?q=${encodeURIComponent(query)}`,
      {
        method: 'GET',
        signal,
      },
    ),
};
