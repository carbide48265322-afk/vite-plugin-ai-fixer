import pc from "picocolors";
import type { CollectedError, BuildAnalysisResult } from "./types";

/**
 * 终端宽度常量
 */
const TERMINAL_WIDTH = 60;

/**
 * 渲染分隔线
 */
function separator(title?: string): string {
    if (title) {
        const padding = TERMINAL_WIDTH - title.length - 4;
        const left = Math.floor(padding / 2);
        const right = padding - left;
        return `━`.repeat(left) + ` ${title} ` + `━`.repeat(right);
    }
    return `━`.repeat(TERMINAL_WIDTH);
}

/**
 * 渲染代码块（用边框包裹）
 */
function codeBlock(code: string): string {
    const lines = code.split("\n");
    const maxWidth = Math.max(...lines.map((l) => l.length));
    const width = maxWidth + 4;

    const top = `┌${`─`.repeat(width - 2)}┐`;
    const bottom = `└${`─`.repeat(width - 2)}┘`;

    const content = lines
        .map((line) => {
            const padding = width - line.length - 4;
            return `│ ${line}${` `.repeat(padding)} │`;
        })
        .join("\n");

    return `${top}\n${content}\n${bottom}`;
}

/**
 * 获取解决方案类型的标签和颜色
 */
function getSolutionLabel(type: string): {
    label: string;
    color: (s: string) => string;
} {
    switch (type) {
        case "code":
            return { label: "代码修改", color: pc.cyan };
        case "command":
            return { label: "执行命令", color: pc.green };
        case "config":
            return { label: "配置修改", color: pc.yellow };
        case "explanation":
            return { label: "说明", color: pc.gray };
        default:
            return { label: type, color: pc.white };
    }
}

/**
 * 渲染 AI 分析结果（聚焦解决方案）
 */
export function renderAnalysisResult(
    errors: CollectedError[],
    result: BuildAnalysisResult,
): void {
    // 标题
    console.log(pc.green(`🤖 vite-plugin-ai-fixer 分析结果`));
    console.log();

    // 如果 AI 分析为空（降级情况），渲染原始错误
    if (result.errors.length === 0) {
        renderFallback(errors);
        return;
    }

    // 逐个渲染 AI 分析结果
    result.errors.forEach((analysis, index) => {
        // 简化的错误信息
        let location = pc.blue(`📄 ${analysis.file}`);
        if (analysis.line) location += pc.dim(`:${analysis.line}`);
        if (analysis.column) location += pc.dim(`:${analysis.column}`);
        console.log(location);

        // 根因分析（简化）
        const confidencePercent = Math.round(analysis.confidence * 100);
        const confidenceColor =
            analysis.confidence >= 0.8
                ? pc.green
                : analysis.confidence >= 0.5
                  ? pc.yellow
                  : pc.red;

        console.log(
            `🔍 根因 (${confidenceColor(`置信度 ${confidencePercent}%`)}):`,
        );
        console.log(pc.dim(`  ${analysis.rootCause}`));
        console.log();

        // 解决方案（聚焦）
        console.log(pc.bold(`💡 解决方案:`));
        analysis.solutions.forEach((solution, sIndex) => {
            const { label, color } = getSolutionLabel(solution.type);
            console.log(
                `  ${sIndex + 1}. ${color(label)}: ${solution.description}`,
            );

            if (solution.code) {
                console.log();
                console.log(codeBlock(solution.code));
            }

            if (solution.command) {
                console.log();
                console.log(codeBlock(solution.command));
            }

            console.log();
        });
    });

    // 总结
    if (result.summary) {
        console.log(pc.bold(`📋 总结:`));
        console.log(pc.dim(`  ${result.summary}`));
        console.log();
    }

    // 提示：Vite 原始错误将在稍后显示
    console.log(pc.yellow(`⏳ Vite 原始错误信息将在 2 秒后显示...`));
    console.log();
}

/**
 * 渲染降级输出（AI 分析不可用时，显示原始错误）
 */
function renderFallback(errors: CollectedError[]): void {
    console.log(pc.yellow("⚠️  AI 分析不可用，显示原始错误信息："));
    console.log();

    errors.forEach((error, index) => {
        console.log(pc.dim(separator(`错误 ${index + 1}/${errors.length}`)));
        console.log();

        let location = pc.blue(`  📄 ${error.file}`);
        if (error.line) location += pc.dim(`:${error.line}`);
        if (error.column) location += pc.dim(`:${error.column}`);
        console.log(location);
        console.log(pc.red(`  ❌ ${error.message}`));
        console.log();
    });

    console.log(pc.dim(separator()));
    console.log();
    console.log(
        pc.yellow(
            "💡 提示：请检查 vite-plugin-ai-fixer 的 API Key 配置和网络连接",
        ),
    );
    console.log();
}
