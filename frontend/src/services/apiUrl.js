// Esta URL é pública: o navegador precisa dela para acessar a API.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
