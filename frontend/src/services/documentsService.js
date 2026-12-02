import { apiDownload, apiRequest } from './apiClient';

export function getDocuments() {
  return apiRequest('/documents');
}

export function getDocumentOptions() {
  return apiRequest('/documents/options');
}

export function uploadDocument({ processId, typeDocumentId, expiresAt, file }) {
  const body = new FormData();
  body.append('processId', processId);
  body.append('typeDocumentId', typeDocumentId);
  if (expiresAt) body.append('expiresAt', expiresAt);
  body.append('file', file);
  return apiRequest('/documents', { method: 'POST', body });
}

export function downloadDocument(id) {
  return apiDownload(`/documents/${encodeURIComponent(id)}/download`);
}

export function reviewDocument(id, input) {
  return apiRequest(`/documents/${encodeURIComponent(id)}/review`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
