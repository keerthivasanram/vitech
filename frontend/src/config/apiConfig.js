// Central API Configuration
// Set VITE_API_URL in .env.production for a custom domain or ngrok URL.
// Falls back to same-origin in production, localhost:5000 in dev.

const API_BASE_URL = import.meta.env.VITE_API_URL
    || (import.meta.env.DEV ? 'http://localhost:5000' : window.location.origin);

// For explicit ngrok usage, you can uncomment and set it here:
// const API_BASE_URL = 'https://xxxx.ngrok-free.app'; 

export const getApiUrl = (endpoint) => {
    const base = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${base}${path}`;
};

export const NGROK_HEADERS = {
    'ngrok-skip-browser-warning': '69420' // Secret bypass code
};

export default API_BASE_URL;
