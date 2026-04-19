import type { ErrorWithContext } from "./types";

/**
 * 生成 System Prompt
 */
export function buildSystemPrompt(locale: "zh-CN" | "en"): string {
    if (locale === "zh-CN") {
        return `你是一个前端构建错误分析专家。你的任务是分析 Vite 构建过程中产生的错误，找出根因并提供可执行的解决方案。

要求：
1. 根因分析要简洁准确，指出具体是哪行代码/配置导致的问题
2. 解决方案要具体可执行，优先提供代码修改，其次提供命令
3. 如果有多个解决方案，按推荐优先级排序
4. 置信度反映你对该分析的确定程度（0-1）
5. 使用中文回答
6. 严格按照以下 JSON 格式返回结果，不要包含任何其他文字，不要包含 Markdown 标题，不要包含任何解释性文字：
{
  "errors": [
    {
      "file": "文件路径",
      "line": 行号,
      "column": 列号,
      "rootCause": "根因分析",
      "confidence": 0.9,
      "solutions": [
        {
          "type": "code",
          "description": "修复步骤描述",
          "code": "代码内容"
        }
      ]
    }
  ],
  "summary": "整体总结"
}`;
    }

    return `You are a frontend build error analysis expert. Your task is to analyze errors from Vite builds, identify root causes, and provide actionable solutions.

Requirements:
1. Root cause analysis should be concise and accurate, pointing to the specific code/config line
2. Solutions should be actionable, prioritizing code changes over commands
3. If multiple solutions exist, order by recommendation priority
4. Confidence reflects your certainty (0-1)
5. Respond in English
6. Strictly return the result in the following JSON format, without any other text, no Markdown headers, no explanatory text:
{
  "errors": [
    {
      "file": "file path",
      "line": line number,
      "column": column number,
      "rootCause": "root cause analysis",
      "confidence": 0.9,
      "solutions": [
        {
          "type": "code",
          "description": "fix step description",
          "code": "code content"
        }
      ]
    }
  ],
  "summary": "overall summary"
}`;
}

/**
 * 生成 User Prompt
 */
export function buildUserPrompt(
    errors: ErrorWithContext[],
    locale: "zh-CN" | "en",
): string {
    const projectInfo = errors[0]?.projectInfo;

    const framework = projectInfo?.framework ?? "Unknown";
    const ts = projectInfo?.typescript ? "Yes" : "No";
    const strict = projectInfo?.strictMode ? "Yes" : "No";
    const target = projectInfo?.tsTarget ?? "N/A";

    let prompt = "";

    if (locale === "zh-CN") {
        prompt += `## 项目信息\n`;
        prompt += `- 框架：${framework}\n`;
        prompt += `- 构建工具：Vite\n`;
        prompt += `- TypeScript：${ts}\n`;
        prompt += `- 严格模式：${strict}\n`;
        if (projectInfo?.typescript) {
            prompt += `- 编译目标：${target}\n`;
        }
        prompt += `\n## 构建错误（共 ${errors.length} 个）\n\n`;

        errors.forEach((error, index) => {
            prompt += `### 错误 ${index + 1}\n`;
            prompt += `- 文件：${error.file}\n`;
            if (error.line) prompt += `- 位置：第 ${error.line} 行`;
            if (error.column) prompt += `，第 ${error.column} 列`;
            if (error.line) prompt += `\n`;
            prompt += `- 错误类型：${error.category}\n`;
            prompt += `- 错误消息：${error.message}\n`;

            if (error.codeSnippet) {
                prompt += `\n#### 源代码上下文\n\`\`\`\n${error.codeSnippet}\n\`\`\`\n`;
            }

            prompt += "\n";
        });

        prompt += `请分析以上错误的根因并提供解决方案。`;
    } else {
        prompt += `## Project Info\n`;
        prompt += `- Framework: ${framework}\n`;
        prompt += `- Build Tool: Vite\n`;
        prompt += `- TypeScript: ${ts}\n`;
        prompt += `- Strict Mode: ${strict}\n`;
        if (projectInfo?.typescript) {
            prompt += `- Compiler Target: ${target}\n`;
        }
        prompt += `\n## Build Errors (${errors.length} total)\n\n`;

        errors.forEach((error, index) => {
            prompt += `### Error ${index + 1}\n`;
            prompt += `- File: ${error.file}\n`;
            if (error.line) prompt += `- Location: Line ${error.line}`;
            if (error.column) prompt += `, Column ${error.column}`;
            if (error.line) prompt += `\n`;
            prompt += `- Type: ${error.category}\n`;
            prompt += `- Message: ${error.message}\n`;

            if (error.codeSnippet) {
                prompt += `\n#### Source Context\n\`\`\`\n${error.codeSnippet}\n\`\`\`\n`;
            }

            prompt += "\n";
        });

        prompt += `Please analyze the root causes and provide solutions for the above errors.`;
    }

    return prompt;
}
