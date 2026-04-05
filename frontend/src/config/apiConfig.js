// Central API Configuration
// Replace the BASE_URL with your ngrok public URL when sharing externally
// Example: https://xxxx.ngrok-free.app

const isProduction = import.meta.env.PROD;
const API_BASE_URL = window.location.origin.includes('localhost') 
    ? 'http://localhost:5000' 
    : window.location.origin;

// For explicit ngrok usage, you can uncomment and set it here:
// const API_BASE_URL = 'https://xxxx.ngrok-free.app'; 

export const getApiUrl = (endpoint) => {
    const base = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${base}${path}`;
};

export const GITHUB_HEADERS = {
    'ngrok-skip-browser-warning': '69420' // Secret bypass code
};

export default API_BASE_URL;
