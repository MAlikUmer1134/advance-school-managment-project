export async function loadReport(month, token, signal, request = fetch) {
  if (!token) throw new Error('Please log in as administrator again.');
  const response = await request(`/api/reports?month=${encodeURIComponent(month)}`, {
    signal, headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, cache: 'no-store'
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('Reporting API is unavailable. Check that the backend is running on port 5000.'); }
  if (!response.ok) throw new Error(data.message || `Report request failed (${response.status}).`);
  if (!data || !Array.isArray(data.classes)) throw new Error('Invalid report response. Restart the updated backend.');
  return data;
}
export function localMonth(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
}
