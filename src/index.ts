import type { AiFixerOptions } from "./config";
import { resolveConfig } from "./config";
import { collectContext } from "./context";
import { analyzeErrors } from "./analyzer";
import { renderAnalysisResult } from "./renderer";

console.log("[ai-fixer] Plugin loaded");

export default function aiFixer(options: AiFixerOptions): any {
    console.log("[ai-fixer] Plugin initialized with options:", options);
    const config = resolveConfig(options);
    console.log("[ai-fixer] Resolved config:", config);
    const warnings: any[] = [];
    let rootDir = process.cwd();
    let capturedErrors: any[] = [];
    let handled = false;
    const origExit = process.exit;

    return {
        name: "vite-plugin-ai-fixer",
        apply: "build",
        enforce: "post",

        configResolved(viteConfig: any) {
            rootDir = viteConfig.root;
            console.log("[ai-fixer] Config resolved, rootDir:", rootDir);
        },

        buildStart() {
            console.log("[ai-fixer] Build start");
            capturedErrors = [];
            warnings.length = 0;
            handled = false;

            // 拦截 process.exit，在退出前处理错误
            (process.exit as any) = (code: any) => {
                console.log("[ai-fixer] Process exit with code:", code);
                process.exit = origExit;
                if (code !== 0 && !handled && capturedErrors.length > 0) {
                    console.log("[ai-fixer] Handling error on exit");
                    handled = true;
                    const error = capturedErrors[0];
                    // 立即处理错误，不使用 setTimeout
                    collectAndAnalyze(error)
                        .then(() => {
                            console.log(
                                "[ai-fixer] AI analysis completed, exiting process",
                            );
                            origExit(code);
                        })
                        .catch((err) => {
                            console.error(
                                "[ai-fixer] Error during AI analysis:",
                                err,
                            );
                            origExit(code);
                        });
                } else {
                    origExit(code);
                }
            };

            // 监听 uncaughtException 事件
            process.on("uncaughtException", (error) => {
                console.log("[ai-fixer] Uncaught exception:", error);
                if (!handled) {
                    handled = true;
                    const errorObj = normalizeError(error);
                    capturedErrors.push(errorObj);
                    // 立即处理错误，不使用 setTimeout
                    collectAndAnalyze(errorObj).catch(console.error);
                }
            });
        },

        // Vite 8 新钩子：拦截日志（包括错误）
        onLog(level: string, log: any) {
            console.log(
                `[ai-fixer] onLog: level=${level}, log=${JSON.stringify(log, null, 2)}`,
            );

            // 检查是否是严重的警告，需要视为错误处理
            const isSeriousWarning =
                level === "warn" &&
                (log.code === "UNRESOLVED_IMPORT" ||
                    log.code === "PARSE_ERROR" ||
                    log.code === "SYNTAX_ERROR" ||
                    log.message?.includes("Failed to resolve") ||
                    log.message?.includes("Cannot find module") ||
                    log.message?.includes("Module not found") ||
                    log.message?.includes("Could not resolve") ||
                    log.message?.includes("Rolldown failed"));

            if (level === "error" || isSeriousWarning) {
                // 处理 Rolldown 错误格式
                const errorObj = normalizeError(log);
                capturedErrors.push(errorObj);
                console.log(
                    `[ai-fixer] Captured error: ${JSON.stringify(errorObj, null, 2)}`,
                );
            } else if (level === "warn") {
                warnings.push(log);
            }
        },

        // 兼容旧版本 Vite 的 warn 钩子
        warn(warning: any) {
            warnings.push(warning);
        },

        // 兼容旧版本 Vite 的 buildEnd 钩子
        buildEnd(error: any) {
            console.log("[ai-fixer] Build end, error:", error);
            console.log("[ai-fixer] Captured errors:", capturedErrors);
            console.log("[ai-fixer] Handled:", handled);

            // 优先处理 buildEnd 传入的错误（旧版本 Vite）
            if (error) {
                console.log("[ai-fixer] Handling buildEnd error");
                handled = true;
                const errorObj = normalizeError(error);
                collectAndAnalyze(errorObj);
            }
        },

        // 尝试通过 closeBundle 钩子捕获错误
        async closeBundle(error: any) {
            console.log("[ai-fixer] Close bundle, error:", error);
            console.log(
                "[ai-fixer] Captured errors in closeBundle:",
                capturedErrors,
            );

            process.exit = origExit;

            // 处理 Vite 8 中通过 onLog 捕获的错误
            if (!handled && capturedErrors.length > 0) {
                console.log(
                    "[ai-fixer] Handling captured errors in closeBundle",
                );
                handled = true;
                const error = capturedErrors[0];
                // 直接等待异步操作完成
                await collectAndAnalyze(error).catch(console.error);
            } else if (error && !handled) {
                console.log("[ai-fixer] Handling closeBundle error");
                handled = true;
                const errorObj = normalizeError(error);
                // 直接等待异步操作完成
                await collectAndAnalyze(errorObj).catch(console.error);
            } else {
                console.log("[ai-fixer] No errors to handle in closeBundle");
            }
        },
    };

    // 标准化错误格式，兼容 Vite 8 (Rolldown) 和旧版本
    function normalizeError(error: any): any {
        if (!error) return error;

        // 处理 Rolldown 错误格式
        if (error.errors && Array.isArray(error.errors)) {
            // 如果有 errors 数组，使用第一个错误
            return error.errors[0] || error;
        }

        // 处理字符串错误
        if (typeof error === "string") {
            return { message: error };
        }

        // 处理包含 message 属性的错误
        if (error.message) {
            return error;
        }

        return error;
    }

    async function collectAndAnalyze(error: any) {
        if (!config.apiKey) {
            console.log(
                "\n⚠️  vite-plugin-ai-fixer: 未配置 apiKey，跳过 AI 分析",
            );
            return;
        }

        // 合并所有错误来源
        const allErrors = [];
        if (error) {
            allErrors.push(error);
        }
        allErrors.push(...capturedErrors);
        allErrors.push(...warnings);

        // 处理每个错误
        const collected = [];
        for (const err of allErrors) {
            const processed = toCollectedError(err);
            collected.push(processed);
        }

        // 去重
        const seen = new Set<string>();
        const uniqueErrors = collected.filter((e) => {
            if (seen.has(e.id)) return false;
            seen.add(e.id);
            return true;
        });

        if (uniqueErrors.length === 0) {
            return;
        }

        const limited = uniqueErrors.slice(0, config.maxErrors);
        const withContext = collectContext(
            limited,
            rootDir,
            config.contextLines,
        );
        try {
            const result = await analyzeErrors(withContext, config);
            renderAnalysisResult(limited, result);

            // 延迟 2 秒后显示 Vite 原始错误
            await new Promise((resolve) => {
                setTimeout(() => {
                    resolve(null);
                }, 2000);
            });
        } catch (err) {
            console.error("\n⚠️  AI 分析过程中发生错误");
        }
    }

    // 从 collector.ts 复制 toCollectedError 函数，以便在 index.ts 中使用
    function toCollectedError(error: any): any {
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

    function extractFile(error: any): string {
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

    function extractLine(error: any): number | undefined {
        if (error.loc?.line) return error.loc.line;

        const match = error.message?.match(/(?:in|at) .+?:(\d+)(?::(\d+))?/);
        if (match) return parseInt(match[1], 10);

        return undefined;
    }

    function extractColumn(error: any): number | undefined {
        if (error.loc?.column) return error.loc.column;

        const match = error.message?.match(/(?:in|at) .+?:\d+:(\d+)/);
        if (match) return parseInt(match[1], 10);

        return undefined;
    }

    function classifyError(error: any): string {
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

    function generateErrorId(
        file: string,
        line: number | undefined,
        message: string,
    ): string {
        const crypto = require("crypto");
        const raw = `${file}:${line ?? ""}:${message}`;
        return crypto.createHash("md5").update(raw).digest("hex").slice(0, 12);
    }
}

export type { AiFixerOptions } from "./config";
