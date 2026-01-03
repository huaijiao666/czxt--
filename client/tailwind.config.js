/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // 终端主题色
        terminal: {
          bg: '#0a0e14',
          text: '#b3b1ad',
          green: '#91b362',
          blue: '#59c2ff',
          orange: '#ff8f40',
          red: '#f07178',
          purple: '#d2a6ff',
          cyan: '#95e6cb',
          yellow: '#ffb454',
        },
        // 磁盘可视化色
        disk: {
          free: '#2d3748',
          system: '#c53030',
          inode: '#dd6b20',
          data: '#3182ce',
          hover: '#4a5568',
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'Monaco', 'monospace'],
      },
      animation: {
        'cursor-blink': 'blink 1s step-end infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        blink: {
          '0%, 100%': { opacity: 1 },
          '50%': { opacity: 0 },
        },
        fadeIn: {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
        slideUp: {
          '0%': { opacity: 0, transform: 'translateY(10px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};

