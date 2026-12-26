const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expo,
  { ignores: ["dist/*", "android/*", ".expo/*", "expo-env.d.ts"] },
  {
    files: ["src/**"],
    ignores: ["src/components/icons.ts"],
    rules: { "no-restricted-imports": ["error", { paths: [{ name: "lucide-react-native", message: "It loads every icon there is. Use components/icons.ts." }] }] },
  },
]);
