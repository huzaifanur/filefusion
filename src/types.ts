export interface FileCombinerConfig {
    includedExtensions: string[];
    excludePatterns: string[];
    maxDepth: number;
}

export interface CombineResult {
    outputFile: string;
    outputPath: string;
    fileCount: number;
    files: string[];
}

export interface PreviewResult {
    files: string[];
    error?: string;
}