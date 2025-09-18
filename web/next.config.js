/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@qyzmet/ui"],
  i18n: {
    locales: ["ru", "kk"],
    defaultLocale: "ru",
  },
};

module.exports = nextConfig;
