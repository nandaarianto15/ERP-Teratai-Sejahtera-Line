import defaultTheme from 'tailwindcss/defaultTheme';
import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './vendor/laravel/framework/src/Illuminate/Pagination/resources/views/*.blade.php',
        './storage/framework/views/*.php',
        './resources/views/**/*.blade.php',
        './resources/js/**/*.tsx',
    ],
    theme: {
        extend: {
            colors: {
                primary: {
                    DEFAULT: '#1D4E9E',
                    hover: '#173F82',
                    active: '#12336B',
                    tint: '#EEF4FC',
                    tintborder: '#C3D7F2',
                    soft: '#F5F8FD',
                },
                navy: '#0B223D',
                maritime: '#0B223D',
                accent: '#0A9ADB',
                accenttint: '#E6F6FD',
                oceanteal: '#0A9ADB',
                ink: '#0F172A',
                muted: '#5B6B82',
                subtle: '#8796AA',
                appbg: '#F3F6FA',
                surface: '#FFFFFF',
                surfacemuted: '#F8FAFC',
                hairline: '#E2E8F0',
                hairlineSoft: '#EEF2F7',
                warn: '#B45309',
                ok: '#15803D',
                danger: '#C0262D',
                info: '#1D4E9E',
                sidebar: '#0B223D',
                sidebarhover: '#163457',
                cream: '#FFFFFF',
                gold: '#0A9ADB',
                stone: '#CBD5E1',
            },
            fontFamily: {
                sans: ['"Plus Jakarta Sans"', ...defaultTheme.fontFamily.sans],
                mono: ['"IBM Plex Mono"', ...defaultTheme.fontFamily.mono],
            },
            boxShadow: {
                card: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px -20px rgba(15,23,42,0.22)',
                'card-hover': '0 2px 4px rgba(15,23,42,0.04), 0 18px 36px -24px rgba(15,23,42,0.30)',
                pop: '0 16px 48px -16px rgba(15,23,42,0.24), 0 2px 6px rgba(15,23,42,0.05)',
            },
        },
    },
    plugins: [forms],
};
