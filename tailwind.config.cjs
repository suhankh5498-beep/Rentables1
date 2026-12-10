/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Space Grotesk', 'Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Plus Jakarta Sans', 'system-ui', 'sans-serif']
      },
      colors: {
        canvas: '#F7F4EE',
        surface: '#FFFFFF',
        'surface-muted': '#FAF7F1',
        petrol: {
          DEFAULT: '#134454',
          deep: '#0D313D',
          light: '#1B5A6E'
        },
        saffron: {
          DEFAULT: '#F2B134',
          hover: '#E4A122'
        },
        emerald: {
          trust: '#067D62',
          bright: '#28B49E'
        },
        ink: {
          DEFAULT: '#162024',
          muted: '#536268'
        }
      },
      transitionTimingFunction: {
        expo: 'cubic-bezier(0.22, 1, 0.36, 1)'
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgb(19 68 84 / 0.04)',
        tactile: '0 1px 2px rgb(19 68 84 / 0.04), 0 8px 24px -12px rgb(19 68 84 / 0.12)',
        elevated: '0 2px 4px rgb(19 68 84 / 0.04), 0 16px 40px -16px rgb(19 68 84 / 0.16)'
      },
      backdropBlur: {
        xs: '2px'
      }
    }
  },
  plugins: []
};
