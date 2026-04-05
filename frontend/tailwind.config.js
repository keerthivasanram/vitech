/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                primary: {
                    DEFAULT: 'var(--primary)',
                    hover: 'var(--primary-hover)',
                },
                secondary: {
                    DEFAULT: 'var(--secondary)',
                },
                accent: {
                    DEFAULT: 'var(--accent)',
                },
                dark: {
                    DEFAULT: 'var(--bg-dark)',
                },
                light: {
                    DEFAULT: 'var(--bg-light)',
                },
                surface: {
                    DEFAULT: '#ffffff',
                }
            }
        },
    },
    plugins: [],
}
