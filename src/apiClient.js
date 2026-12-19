// Attach credentials only to same-origin API requests, never external URLs.
const originalFetch = window.fetch.bind(window);
window.fetch = (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, window.location.origin);
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return originalFetch(input, options);
  const headers = new Headers(options.headers || (input instanceof Request ? input.headers : undefined));
  const token = sessionStorage.getItem('token') || localStorage.getItem('token');
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  return originalFetch(input, { ...options, headers }).then(response => {
    const expired = response.status === 401 && url.pathname !== "/api/auth/login";
    const changedPassword = response.ok && url.pathname === "/api/profile/change-password";
    if (token && headers.get("Authorization") === "Bearer " + token && (expired || changedPassword)) {
      for (const storage of [sessionStorage, localStorage]) {
        if (storage.getItem("token") === token || changedPassword) {
          storage.removeItem("token");
          storage.removeItem("user");
        }
      }
      if (window.location.pathname !== "/") window.location.replace("/");
    }
    return response;
  });
};
