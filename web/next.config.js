/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@qyzmet/ui", "@qyzmet/i18n"],
  i18n: {
    locales: ["ru", "kz"],
    defaultLocale: "ru",
  },
};

module.exports = nextConfig;
