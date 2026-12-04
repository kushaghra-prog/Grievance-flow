import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mongodb", "exceljs", "bcryptjs"],
};

export default nextConfig;
