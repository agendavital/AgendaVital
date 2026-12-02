import { apiRequest } from './apiClient';

export function getRoleAccessMatrix() {
  return apiRequest('/access-control/roles');
}

export function saveRolePermissions(roleId, permissions) {
  return apiRequest(`/access-control/roles/${roleId}/permissions`, {
    method: 'PUT',
    body: JSON.stringify({ permissions }),
  });
}

export function getManagedAccounts() {
  return apiRequest('/access-control/accounts');
}

export function getManagedAccountOptions() {
  return apiRequest('/access-control/accounts/options');
}

export function createManagedAccount(account) {
  return apiRequest('/access-control/accounts', {
    method: 'POST',
    body: JSON.stringify(account),
  });
}

export function updateManagedAccountStatus(userId, active) {
  return apiRequest(`/access-control/accounts/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ activo: active }),
  });
}
