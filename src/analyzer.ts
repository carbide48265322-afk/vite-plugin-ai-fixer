import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import type { ErrorWithContext, BuildAnalysisResult } from "./types";
import type { ResolvedConfig } from "./config";
import { buildSystemPrompt, buildUserPrompt } from "./prompts";

/**
 * 定义输出的 Zod Schema（用于验证 LLM 返回的 JSON）
 */
const solutionSchema = z.object({
    type: z.enum(["code", "command", "config", "explanation"]),
    description: z.string(),
    code: z.string().optional(),
    command: z.string().optional(),
});

const errorAnalysisSchema = z.object({
    file: z.string(),
    line: z.number().optional(),
    column: z.number().optional(),
    rootCause: z.string(),
    confidence: z.number().min(0).max(1),
    solutions: z.array(solutionSchema),
});

const buildAnalysisSchema = z.object({
    errors: z.array(errorAnalysisSchema),
    summary: z.string(),
});

/**
 * 创建 LLM 实例（兼容所有 OpenAI 兼容接口）
 */
function createLLM(config: ResolvedConfig): ChatOpenAI {
    return new ChatOpenAI({
        configuration: {
            baseURL: config.baseUrl,
        },
        apiKey: config.apiKey,
        model: config.model,
        temperature: 0.3,
        timeout: config.timeout,
        maxRetries: 2,
    });
}

/**
 * 调用 LLM 分析构建错误（LCEL pipe 写法）
 */
export async function analyzeErrors(
    errors: ErrorWithContext[],
    config: ResolvedConfig,
): Promise<BuildAnalysisResult> {
    const startTime = Date.now();

    // 1. 创建 LLM 实例
    const llm = createLLM(config);

    // 2. 直接构建完整的提示字符串，避免模板解析错误
    const systemPrompt = buildSystemPrompt(config.locale);
    const userPrompt = buildUserPrompt(errors, config.locale);

    // 3. 直接调用 LLM
    try {
        // 显示分析开始提示
        console.log("🤖 开始 AI 分析...");

        // 添加加载动画
        const loadingChars = ["|", "/", "-", "\\"];
        let loadingIndex = 0;
        const loadingInterval = setInterval(() => {
            process.stdout.write(`\r${loadingChars[loadingIndex++]}`);
            loadingIndex %= loadingChars.length;
        }, 100);

        // 使用正确的消息格式
        const result = await llm.invoke([
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ]);

        // 清除加载动画
        clearInterval(loadingInterval);
        process.stdout.write("\r \\r"); // 清除加载字符

        const resultContent = result.content;
        const resultStr =
            typeof resultContent === "string"
                ? resultContent
                : JSON.stringify(resultContent);

        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`✅ AI 分析完成 (${duration}s)\n`);

        // 4. 提取并解析 JSON
        try {
            const jsonStr = extractJSON(resultStr);

            const parsed = JSON.parse(jsonStr);

            // 使用 Zod 验证结果
            const validated = buildAnalysisSchema.parse(parsed);
            return validated;
        } catch (parseError) {
            console.error("\n⚠️  JSON 解析失败");
            // 返回默认错误结果
            return {
                errors: [
                    {
                        file: "unknown",
                        line: 0,
                        column: 0,
                        rootCause: "Failed to parse AI response",
                        confidence: 0.5,
                        solutions: [
                            {
                                type: "explanation",
                                description:
                                    "AI analysis returned non-JSON format",
                                code: "// Check AI response format",
                            },
                        ],
                    },
                ],
                summary: "AI analysis failed due to formatting issues",
            };
        }
    } catch (err) {
        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error(`\n⚠️  AI 分析失败 (${duration}s): ${errorMessage}\n`);

        return {
            errors: [],
            summary: "",
        };
    }
}

/**
 * 从 LLM 输出中提取 JSON 字符串
 * 兼容 LLM 可能返回 markdown 格式
 */
function extractJSON(text: string): string {
    // 尝试匹配 ```json ... ``` 代码块
    const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (codeBlockMatch) {
        return codeBlockMatch[1].trim();
    }

    // 尝试匹配 { ... } JSON 对象
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        return jsonMatch[0];
    }

    // 如果没有找到 JSON，创建一个默认的 JSON 对象
    return JSON.stringify({
        errors: [
            {
                file: "unknown",
                line: 0,
                column: 0,
                rootCause: "Failed to parse AI response",
                confidence: 0.5,
                solutions: [
                    {
                        type: "explanation",
                        description: "AI analysis returned non-JSON format",
                        code: "// Check AI response format",
                    },
                ],
            },
        ],
        summary: "AI analysis failed due to formatting issues",
    });
}
