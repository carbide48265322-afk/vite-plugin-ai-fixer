import { createHash } from "node:crypto";
import type { RollupError } from "rollup";
import type { CollectedError, ErrorCategory } from "./types";

/**
 * 根据错误消息关键词进行分类
 */
function classifyError(error: RollupError): ErrorCategory {
    const msg = error.message || "";
    const code = error.code || "";

    // TypeScript 错误：TS 开头的错误码
    if (code.startsWith("TS") || msg.includes("TypeScript")) {
        return "typescript";
    }

    // 模块解析失败
    if (
        msg.includes("Failed to resolve") ||
        msg.includes("Cannot find module") ||
        msg.includes("Module not found") ||
        msg.includes("Could not resolve")
    ) {
        return "resolve";
    }

    // CSS 错误
    if (
        msg.includes("CSS") ||
        msg.includes("PostCSS") ||
        msg.includes("Tailwind") ||
        msg.includes("sass") ||
        msg.includes("less")
    ) {
        return "css";
    }

    // 语法错误
    if (
        msg.includes("Unexpected token") ||
        msg.includes("SyntaxError") ||
        msg.includes("Unexpected") ||
        code === "PARSE_ERROR"
    ) {
        return "syntax";
    }

    // 插件错误
    if (error.plugin) {
        return "plugin";
    }

    return "unknown";
}

/**
 * 从 RollupError 中提取文件路径
 */
function extractFile(error: RollupError): string {
    // 优先从 loc.file 获取
    if (error.loc?.file) {
        return error.loc.file;
    }
    // 其次从 id 获取
    if (error.id) {
        return error.id;
    }
    // 最后从 message 中尝试提取
    const match = error.message?.match(/(?:in|at) (.+?):(\d+)(?::(\d+))?/);
    if (match) {
        return match[1];
    }
    return "unknown";
}

/**
 * 从 RollupError 中提取行号
 */
function extractLine(error: RollupError): number | undefined {
    if (error.loc?.line) return error.loc.line;

    const match = error.message?.match(/(?:in|at) .+?:(\d+)(?::(\d+))?/);
    if (match) return parseInt(match[1], 10);

    return undefined;
}

/**
 * 从 RollupError 中提取列号
 */
function extractColumn(error: RollupError): number | undefined {
    if (error.loc?.column) return error.loc.column;

    const match = error.message?.match(/(?:in|at) .+?:\d+:(\d+)/);
    if (match) return parseInt(match[1], 10);

    return undefined;
}

/**
 * 生成错误唯一 ID（用于去重）
 */
function generateErrorId(
    file: string,
    line: number | undefined,
    message: string,
): string {
    const raw = `${file}:${line ?? ""}:${message}`;
    return createHash("md5").update(raw).digest("hex").slice(0, 12);
}

/**
 * 将单个 RollupError 转换为 CollectedError
 */
function toCollectedError(error: RollupError): CollectedError {
    const file = extractFile(error);
    const line = extractLine(error);
    const column = extractColumn(error);
    const message = error.message || "Unknown error";
    const category = classifyError(error);
    const id = generateErrorId(file, line, message);

    return {
        id,
        file,
        line,
        column,
        message,
        category,
        raw: error,
    };
}

/**
 * 从 Rollup 构建结果中收集所有错误
 *
 * @param error - buildEnd 钩子收到的错误（可能为 undefined）
 * @param warnings - 通过 warn 钩子收集的警告列表
 * @returns 去重后的 CollectedError 列表
 */
export function collectErrors(
    error: RollupError | undefined,
    warnings: RollupError[] = [],
): CollectedError[] {
    const allErrors: CollectedError[] = [];

    // 1. 致命错误
    if (error) {
        allErrors.push(toCollectedError(error));
    }

    // 2. 警告中的错误级别
    for (const warning of warnings) {
        allErrors.push(toCollectedError(warning));
    }

    // 3. 按 id 去重
    const seen = new Set<string>();
    return allErrors.filter((e) => {
        if (seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
    });
}
