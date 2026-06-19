# OMP Tool Mapping

Skills speak in actions ("dispatch a subagent", "create a todo", "read a file"). On OMP these resolve to the built-in tools below.

## OMP tool mapping

OMP exposes Superpowers skills through internal URLs. When a Superpowers instruction says to invoke a skill, read `skill://<skill-name>` with the `read` tool, or let a human invoke `/skill:<name>` explicitly.

Use OMP built-in coding tools by their lowercase names:

- Read files, directories, internal URLs, archives, and skill URLs with `read`.
- Create files with `write`.
- Edit existing files with `edit`.
- Run shell commands with `bash`.
- Search file contents with `search`.
- Find files by name or glob with `find`.
- Dispatch subagents with `task`.
- Manage task lists with `todo`.

For directory listings, use `read` on the directory. For filename or glob lookup, use `find`.

## Discovery and built-in tools

- OMP discovers installed extension package skills from the package-root `skills/` directory. `omp.skills` is not a manifest field.
- To invoke a skill manually inside an agent response, use `read skill://<skill-name>`.
- `task`, `todo`, and `search` are built-in OMP tools, not optional companion packages.
