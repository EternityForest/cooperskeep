#!/usr/bin/env node
// Convert DokuWiki-flavoured .txt content under content/ to GitHub-Flavored Markdown.
import fs from "node:fs";
import path from "node:path";

function usage() {
  console.log(`Usage: node scripts/dokuwiki-to-markdown.mjs [options]

Options:
  --root <dir>       Root directory to scan (default: content)
  --dry-run          Report what would be converted without writing
  --remove-source    Delete each .txt after its .md is successfully written
  --force            Overwrite existing .md files
  --no-index-stubs   Do not create missing _index.md category stubs
  -h, --help         Show this help
`);
}

function parseArgs(argv) {
  const opts = { root: "content", dryRun: false, removeSource: false, force: false, indexStubs: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--root") opts.root = argv[++i];
    else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--remove-source") opts.removeSource = true;
    else if (arg === "--force") opts.force = true;
    else if (arg === "--no-index-stubs") opts.indexStubs = false;
    else if (arg === "-h" || arg === "--help") {
      usage();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return opts;
}

function humanizeName(name) {
  const spaced = name.replace(/[-_]+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function* walkTxt(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkTxt(full);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".txt")) yield full;
  }
}

// Placeholder store so extracted blocks survive the inline rewriting passes.
function makeStore() {
  const store = [];
  return {
    save(value) {
      const token = `\u0000PH${store.length}\u0000`;
      store.push(value);
      return token;
    },
    restore(text) {
      return text.replace(/\u0000PH(\d+)\u0000/g, (_, n) => store[Number(n)]);
    },
  };
}

function trimBlankEdges(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === "") start++;
  while (end > start && lines[end - 1].trim() === "") end--;
  return lines.slice(start, end);
}

function codeFence(body, lang = "") {
  const clean = trimBlankEdges(
    body
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(/[ \t]+$/, "")),
  );
  return "\n```" + lang + "\n" + clean.join("\n") + "\n```\n";
}

function convertInline(text, store) {
  // DokuWiki <code>...</code> blocks -> fenced GFM code blocks.
  text = text.replace(/<code(?:\s+([A-Za-z0-9_+.-]+))?\s*>([\s\S]*?)<\/code>/gi, (_, lang, body) => {
    return store.save(codeFence(body, (lang || "").trim()));
  });

  // DokuWiki monospace: ''...''. Multi-line spans become fenced blocks;
  // single-line spans become inline code.
  text = text.replace(/''([\s\S]*?)''/g, (match, body) => {
    if (body.includes("\n")) return store.save(codeFence(body, ""));
    return "`" + body.trim() + "`";
  });

  // DokuWiki no-formatting: %%...%%
  text = text.replace(/%%([\s\S]*?)%%/g, (_, body) => {
    return store.save(body.replace(/([\\`*_{}[\]()#+.!>|-])/g, "\\$1"));
  });

  // BBCode leftovers used by the original site.
  text = text.replace(/#\^\s*/g, "");
  text = text.replace(/\[url=([^\]\s]+)\]([\s\S]*?)\[\/url\]/gi, (_, url, label) => {
    const trimmed = label.trim();
    return `[${trimmed || url}](${url})`;
  });
  text = text.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, "*$1*");
  text = text.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, "**$1**");
  text = text.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "__$1__");

  // HTML inline tags that have GFM equivalents.
  text = text.replace(/<(?:del|s)>([\s\S]*?)<\/(?:del|s)>/gi, "~~$1~~");

  // DokuWiki media and links.
  text = text.replace(/\{\{([^}|\n]+)(?:\|([^}\n]+))?\}\}/g, (_, src, alt) => {
    return `![${(alt || "").trim()}](${src.trim()})`;
  });
  text = text.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_, target, label) => {
    return `[${(label || target).trim()}](${target.trim()})`;
  });

  // DokuWiki italic //text// (skips URLs, code, and placeholders).
  text = text.replace(/(?<![:\w/])\/\/(?=\S)([^\n]+?)(?<=\S)\/\/(?![\w/])/g, "*$1*");

  return text;
}

function convertBlocks(text) {
  const lines = text.split("\n");
  const out = [];
  const pushBlank = () => {
    if (out.length > 0 && out[out.length - 1] !== "") out.push("");
  };

  for (const raw of lines) {
    const line = raw.replace(/[ \t]+$/, "");

    // DokuWiki headings: ====== h1 ======, ===== h2 =====, ==== h3 ==== ...
    const heading = line.match(/^\s*(={2,})\s*(.*?)\s*(={2,})\s*$/);
    if (heading && heading[1].length === heading[3].length && heading[2].trim() !== "") {
      const level = Math.min(5, Math.max(1, 7 - heading[1].length));
      pushBlank();
      out.push("#".repeat(level) + " " + heading[2].trim());
      out.push("");
      continue;
    }

    // DokuWiki horizontal rule.
    if (/^\s*-{4,}\s*$/.test(line)) {
      pushBlank();
      out.push("---");
      out.push("");
      continue;
    }

    // DokuWiki lists: two-space indentation per level.
    const unordered = line.match(/^(\s{2,})\*\s+(.*)$/);
    if (unordered) {
      const level = Math.floor(unordered[1].length / 2);
      out.push("  ".repeat(Math.max(0, level - 1)) + "- " + unordered[2]);
      continue;
    }

    const ordered = line.match(/^(\s{2,})-\s+(.*)$/);
    if (ordered) {
      const level = Math.floor(ordered[1].length / 2);
      out.push("  ".repeat(Math.max(0, level - 1)) + "1. " + ordered[2]);
      continue;
    }

    out.push(line);
  }

  return out.join("\n");
}

// DokuWiki turns single newlines into <br>. GFM needs two trailing spaces.
function addHardBreaks(text) {
  const lines = text.split("\n");
  const isSpecial = (line) => {
    if (line === "") return true;
    if (/^\u0000PH\d+\u0000$/.test(line)) return true;
    if (/^#{1,6}\s/.test(line)) return true;
    if (/^\s*([-*+]|\d+\.)\s/.test(line)) return true;
    if (/^(---|```+|>|\|)/.test(line)) return true;
    return false;
  };

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    if (isSpecial(line) || isSpecial(lines[i + 1])) continue;
    if (!line.endsWith("  ")) lines[i] = line + "  ";
  }
  return lines.join("\n");
}

function convert(text) {
  const store = makeStore();
  let result = text.replace(/\r\n?/g, "\n");
  result = convertInline(result, store);
  result = convertBlocks(result);
  result = addHardBreaks(result);
  result = store.restore(result);
  result = result.replace(/\n{3,}/g, "\n\n");
  return result.replace(/^\n+/, "").replace(/\s+$/, "") + "\n";
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const root = path.resolve(opts.root);

  if (!fs.existsSync(root)) {
    console.error(`Root directory not found: ${root}`);
    process.exit(1);
  }

  let converted = 0;
  let skipped = 0;
  let indexStubs = 0;
  const outputDirs = new Set();

  for (const txtPath of walkTxt(root)) {
    const mdPath = txtPath.replace(/\.txt$/i, ".md");
    outputDirs.add(path.dirname(mdPath));
    if (fs.existsSync(mdPath) && !opts.force) {
      console.warn(`skip (exists): ${path.relative(process.cwd(), mdPath)}`);
      skipped++;
      continue;
    }

    const source = fs.readFileSync(txtPath, "utf8");
    const markdown = convert(source);

    if (opts.dryRun) {
      console.log(
        `would convert: ${path.relative(process.cwd(), txtPath)} -> ${path.relative(process.cwd(), mdPath)}`,
      );
      converted++;
      continue;
    }

    fs.writeFileSync(mdPath, markdown, "utf8");

    // Preserve the source timestamp for Hugo's :fileModTime date fallback.
    const stat = fs.statSync(txtPath);
    fs.utimesSync(mdPath, stat.atime, stat.mtime);

    if (opts.removeSource) fs.unlinkSync(txtPath);
    console.log(`converted: ${path.relative(process.cwd(), txtPath)} -> ${path.relative(process.cwd(), mdPath)}`);
    converted++;
  }

  // Hugo only creates a section page for a folder that has an _index.md.
  if (opts.indexStubs) {
    for (const dir of [...outputDirs].sort()) {
      if (path.resolve(dir) === root) continue;
      const indexPath = path.join(dir, "_index.md");
      if (fs.existsSync(indexPath)) continue;

      const title = humanizeName(path.basename(dir));
      if (opts.dryRun) {
        console.log(`would create index stub: ${path.relative(process.cwd(), indexPath)}`);
      } else {
        fs.writeFileSync(indexPath, `# ${title}\n`, "utf8");
        console.log(`created index stub: ${path.relative(process.cwd(), indexPath)}`);
      }
      indexStubs++;
    }
  }

  const verb = opts.dryRun ? "Would convert" : "Converted";
  const createdVerb = opts.dryRun ? "would create" : "created";
  console.log(
    `${verb} ${converted} file(s); skipped ${skipped}; ${createdVerb} ${indexStubs} index stub(s).`,
  );
}

main();
