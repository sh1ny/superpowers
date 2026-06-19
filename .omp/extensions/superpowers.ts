import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";

const EXTREMELY_IMPORTANT_MARKER = "<EXTREMELY_IMPORTANT>";
const BOOTSTRAP_MARKER = "superpowers:using-superpowers bootstrap for omp";

const extensionDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(extensionDir, "../..");
const skillsDir = resolve(packageRoot, "skills");
const bootstrapSkillPath = resolve(skillsDir, "using-superpowers", "SKILL.md");

let cachedBootstrap: string | null | undefined;

export default function superpowersOmpExtension(omp: ExtensionAPI) {
	omp.on("context", async (event) => {
		if (!Array.isArray(event.messages)) return;
		if (event.messages.some(messageContainsBootstrap)) return;

		const bootstrap = getBootstrapContent();
		if (!bootstrap) return;

		const bootstrapMessage = {
			role: "user" as const,
			content: [{ type: "text" as const, text: bootstrap }],
			timestamp: Date.now(),
		};

		const insertAt = firstNonCompactionSummaryIndex(event.messages);
		return {
			messages: [
				...event.messages.slice(0, insertAt),
				bootstrapMessage,
				...event.messages.slice(insertAt),
			],
		};
	});
}

function getBootstrapContent(): string | null {
	if (cachedBootstrap !== undefined) return cachedBootstrap;

	try {
		const skillContent = readFileSync(bootstrapSkillPath, "utf8");
		const body = stripFrontmatter(skillContent);
		cachedBootstrap = `${EXTREMELY_IMPORTANT_MARKER}
${BOOTSTRAP_MARKER}

You have superpowers.

The using-superpowers skill content is included below and is already loaded for this OMP session. Follow it now. Do not try to load using-superpowers again.

${body}

${ompToolMapping()}
</EXTREMELY_IMPORTANT>`;
		return cachedBootstrap;
	} catch {
		cachedBootstrap = null;
		return null;
	}
}

function stripFrontmatter(content: string): string {
	const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
	return (match ? match[1] : content).trim();
}

function ompToolMapping(): string {
	return `## OMP tool mapping

OMP exposes Superpowers skills through internal URLs. When a Superpowers instruction says to invoke a skill, read \`skill://<skill-name>\` with the \`read\` tool, or let a human invoke \`/skill:<name>\` explicitly.

Use OMP built-in coding tools by their lowercase names:

- Read files, directories, internal URLs, archives, and skill URLs with \`read\`.
- Create files with \`write\`.
- Edit existing files with \`edit\`.
- Run shell commands with \`bash\`.
- Search file contents with \`search\`.
- Find files by name or glob with \`find\`.
- Dispatch subagents with \`task\`.
- Manage task lists with \`todo\`.

For directory listings, use \`read\` on the directory. For filename or glob lookup, use \`find\`.`;
}

function messageContainsBootstrap(message: unknown): boolean {
	if (!message || typeof message !== "object") return false;

	if (!("content" in message)) return false;
	const content = message.content;

	if (typeof content === "string") {
		return content.includes(BOOTSTRAP_MARKER);
	}
	if (!Array.isArray(content)) return false;

	return content.some((part) => {
		if (!part || typeof part !== "object") return false;
		if (!("type" in part) || part.type !== "text") return false;
		if (!("text" in part) || typeof part.text !== "string") return false;
		return part.text.includes(BOOTSTRAP_MARKER);
	});
}

function firstNonCompactionSummaryIndex(messages: unknown[]): number {
	let index = 0;
	while (index < messages.length) {
		const message = messages[index];
		if (!message || typeof message !== "object") break;
		if (!("role" in message)) break;
		if (message.role !== "compactionSummary") break;
		index += 1;
	}
	return index;
}
