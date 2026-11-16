import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(currentDirectory, "..");
const locales = ["en", "ru", "am"];

function readLocale(locale) {
  const filePath = path.join(projectDirectory, "messages", `${locale}.json`);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function flatten(value, prefix = "", result = new Map()) {
  if (typeof value === "string") {
    result.set(prefix, value);
    return result;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => flatten(item, `${prefix}[${index}]`, result));
    if (value.length === 0) result.set(`${prefix}[]`, value);
    return result;
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    entries.forEach(([key, item]) => flatten(item, prefix ? `${prefix}.${key}` : key, result));
    if (entries.length === 0) result.set(`${prefix}{}`, value);
    return result;
  }

  result.set(prefix, value);
  return result;
}

function placeholders(value) {
  if (typeof value !== "string") return [];
  return [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)]
    .map((match) => match[1])
    .sort();
}

const dictionaries = Object.fromEntries(locales.map((locale) => [locale, flatten(readLocale(locale))]));
const allKeys = [...new Set(locales.flatMap((locale) => [...dictionaries[locale].keys()]))].sort();
const errors = [];

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(entryPath);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [entryPath] : [];
  });
}

const usedKeys = new Set();
for (const directory of ["app", "components", "context", "lib"]) {
  const sourceDirectory = path.join(projectDirectory, directory);
  for (const filePath of sourceFiles(sourceDirectory)) {
    const source = fs.readFileSync(filePath, "utf8");
    for (const match of source.matchAll(/\bt\(\s*["']([^"']+)["']/g)) {
      usedKeys.add(match[1]);
    }
  }
}

for (const key of allKeys) {
  const values = locales.map((locale) => dictionaries[locale].get(key));

  locales.forEach((locale, index) => {
    if (!dictionaries[locale].has(key)) {
      errors.push(`[missing] ${locale}: ${key}`);
      return;
    }

    const value = values[index];
    if (typeof value === "string" && value.trim().length === 0) {
      errors.push(`[empty] ${locale}: ${key}`);
    }
  });

  if (values.some((value) => value === undefined)) continue;

  const reference = JSON.stringify(placeholders(values[0]));
  locales.slice(1).forEach((locale, index) => {
    const actual = JSON.stringify(placeholders(values[index + 1]));
    if (actual !== reference) {
      errors.push(
        `[placeholders] ${key}: en=${reference}, ${locale}=${actual}`,
      );
    }
  });
}

for (const key of [...usedKeys].sort()) {
  if (!dictionaries.en.has(key)) errors.push(`[unknown-key] source uses: ${key}`);
}

if (errors.length > 0) {
  console.error(`i18n audit failed with ${errors.length} issue(s):`);
  errors.forEach((error) => console.error(`  - ${error}`));
  process.exit(1);
}

console.log(
  `i18n audit passed: ${allKeys.length} localized values and ${usedKeys.size} statically referenced keys match across ${locales.join("/").toUpperCase()}, with no empty strings or placeholder mismatches.`,
);
