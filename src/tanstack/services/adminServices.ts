import { requestJson } from './authServices';

export type AdminUser = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function getAdminUsers(response: unknown): AdminUser[] {
  const candidates = Array.isArray(response)
    ? response
    : isRecord(response) && Array.isArray(response.users)
    ? response.users
    : isRecord(response) && Array.isArray(response.data)
    ? response.data
    : [];

  return candidates.filter(isRecord);
}

export const adminService = {
  getUsers: (token: string): Promise<unknown> =>
    requestJson('/api/admin/users', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }),
};
