export interface AiFixerOptions {
    /** LLM API Key（必填） */
    apiKey: string;
    /** API 地址（必填），如 Ollama: http://localhost:11434/v1 */
    baseUrl: string;
    /** 模型名（必填），如 gpt-4o-mini、qwen2.5-coder */
    model: string;
    /** 输出语言，默认 zh-CN */
    locale?: "zh-CN" | "en";
    /** 上下文行数，默认 4 */
    contextLines?: number;
    /** LLM 调用超时(ms)，默认 30000 */
    timeout?: number;
    /** 最多分析几个错误，默认 10 */
    maxErrors?: number;
    /** 是否禁用插件 */
    disable?: boolean;
}

export interface ResolvedConfig {
    apiKey: string;
    baseUrl: string;
    model: string;
    locale: "zh-CN" | "en";
    contextLines: number;
    timeout: number;
    maxErrors: number;
    disable: boolean;
}

export function resolveConfig(options: AiFixerOptions): ResolvedConfig {
    return {
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        model: options.model,
        locale: options.locale ?? "zh-CN",
        contextLines: options.contextLines ?? 4,
        timeout: options.timeout ?? 30000,
        maxErrors: options.maxErrors ?? 10,
        disable: options.disable ?? false,
    };
}
