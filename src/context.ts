import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import type { CollectedError, ErrorWithContext, ProjectInfo } from "./types";

/**
 * 推断项目使用的框架
 */
function detectFramework(rootDir: string): string | undefined {
    const pkgPath = resolve(rootDir, "package.json");
    if (!existsSync(pkgPath)) return undefined;

    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
    const allDeps = {
        ...pkg.dependencies,
        ...pkg.devDependencies,
    };

    if (allDeps["react"] || allDeps["@types/react"]) return "React";
    if (allDeps["vue"] || allDeps["@vitejs/plugin-vue"]) return "Vue";
    if (allDeps["svelte"] || allDeps["@sveltejs/vite-plugin-svelte"])
        return "Svelte";
    if (allDeps["solid-js"]) return "SolidJS";
    if (allDeps["preact"]) return "Preact";

    return undefined;
}

/**
 * 读取 TypeScript 配置
 */
function readTsConfig(rootDir: string): {
    strictMode?: boolean;
    target?: string;
} {
    const tsconfigPath = resolve(rootDir, "tsconfig.json");
    if (!existsSync(tsconfigPath)) return {};

    try {
        const content = readFileSync(tsconfigPath, "utf-8");
        const tsconfig = JSON.parse(content);
        const compilerOptions = tsconfig.compilerOptions || {};

        return {
            strictMode: compilerOptions.strict === true,
            target: compilerOptions.target,
        };
    } catch {
        return {};
    }
}

/**
 * 收集项目信息
 */
export function collectProjectInfo(rootDir: string): ProjectInfo {
    const tsconfig = readTsConfig(rootDir);

    return {
        framework: detectFramework(rootDir),
        buildTool: "vite",
        typescript: existsSync(resolve(rootDir, "tsconfig.json")),
        strictMode: tsconfig.strictMode,
        tsTarget: tsconfig.target,
    };
}

/**
 * 从源文件中提取出错行周围的代码片段
 */
function extractCodeSnippet(
    filePath: string,
    line: number | undefined,
    contextLines: number,
): string | undefined {
    if (!line || !existsSync(filePath)) return undefined;

    try {
        const content = readFileSync(filePath, "utf-8");
        const lines = content.split("\n");

        const start = Math.max(0, line - contextLines - 1); // 转为 0-based
        const end = Math.min(lines.length, line + contextLines);

        const snippet = lines.slice(start, end);

        // 添加行号
        const numbered = snippet
            .map((code, i) => {
                const lineNum = start + i + 1;
                const prefix = lineNum === line ? " > " : "   ";
                return `${prefix}${String(lineNum).padStart(3)} | ${code}`;
            })
            .join("\n");

        return numbered;
    } catch {
        return undefined;
    }
}

/**
 * 推断文件的语言（用于代码高亮标记）
 */
function detectLanguage(filePath: string): string {
    if (filePath.endsWith(".tsx") || filePath.endsWith(".jsx")) return "tsx";
    if (filePath.endsWith(".ts")) return "typescript";
    if (filePath.endsWith(".vue")) return "vue";
    if (filePath.endsWith(".svelte")) return "svelte";
    if (filePath.endsWith(".css")) return "css";
    if (filePath.endsWith(".scss")) return "scss";
    if (filePath.endsWith(".less")) return "less";
    if (filePath.endsWith(".html")) return "html";
    return "typescript";
}

/**
 * 为错误列表添加代码上下文
 */
export function collectContext(
    errors: CollectedError[],
    rootDir: string,
    contextLines: number = 4,
): ErrorWithContext[] {
    const projectInfo = collectProjectInfo(rootDir);

    return errors.map((error) => {
        // 尝试解析文件绝对路径
        let absolutePath: string;
        if (error.file === "unknown") {
            absolutePath = "";
        } else if (error.file.startsWith("/")) {
            absolutePath = error.file;
        } else {
            absolutePath = resolve(rootDir, error.file);
        }

        const codeSnippet = extractCodeSnippet(
            absolutePath,
            error.line,
            contextLines,
        );

        return {
            ...error,
            codeSnippet,
            projectInfo,
        };
    });
}
