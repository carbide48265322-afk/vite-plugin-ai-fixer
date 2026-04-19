// 错误分类
export type ErrorCategory =
    | "typescript"
    | "resolve"
    | "css"
    | "plugin"
    | "syntax"
    | "unknown";

// 收集到的错误
export interface CollectedError {
    id: string;
    file: string;
    line?: number;
    column?: number;
    message: string;
    category: ErrorCategory;
    raw: any;
}

// 项目信息
export interface ProjectInfo {
    framework?: string;
    buildTool: "vite";
    typescript: boolean;
    strictMode?: boolean;
    tsTarget?: string;
}

// 带上下文的错误
export interface ErrorWithContext extends CollectedError {
    codeSnippet?: string;
    projectInfo: ProjectInfo;
}

// 解决方案
export interface Solution {
    type: "code" | "command" | "config" | "explanation";
    description: string;
    code?: string;
    command?: string;
}

// 单个错误的分析结果
export interface ErrorAnalysis {
    file: string;
    line?: number;
    column?: number;
    rootCause: string;
    confidence: number;
    solutions: Solution[];
}

// 完整的构建分析结果
export interface BuildAnalysisResult {
    errors: ErrorAnalysis[];
    summary: string;
}
