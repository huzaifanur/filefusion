import * as fs from 'fs';
import * as path from 'path';
import { FileCombinerConfig, CombineResult } from './types';

export class FileCombiner {
    async combineFiles(rootPath: string, config: FileCombinerConfig): Promise<CombineResult> {
        const files: string[] = [];
        let combinedContent = '';
        let fileCount = 0;

        const processDirectory = async (currentPath: string, currentDepth: number): Promise<void> => {
            if (config.maxDepth >= 0 && currentDepth > config.maxDepth) {
                return;
            }

            try {
                const entries = await fs.promises.readdir(currentPath, { withFileTypes: true });
                
                for (const entry of entries) {
                    const fullPath = path.join(currentPath, entry.name);
                    
                    if (entry.isDirectory()) {
                        await processDirectory(fullPath, currentDepth + 1);
                    } else if (entry.isFile()) {
                        if (this.shouldIncludeFile(entry.name, config)) {
                            const relativePath = path.relative(rootPath, fullPath);
                            const fileContent = await fs.promises.readFile(fullPath, 'utf8');
                            
                            combinedContent += `// File: ${relativePath}\n`;
                            combinedContent += fileContent;
                            combinedContent += '\n\n';
                            
                            files.push(relativePath);
                            fileCount++;
                        }
                    }
                }
            } catch (error) {
                console.error(`Error processing directory ${currentPath}:`, error);
            }
        };

        await processDirectory(rootPath, 0);

        const folderName = path.basename(rootPath);
        const outputFileName = `${folderName}_combined.txt`;
        const outputPath = path.join(rootPath, outputFileName);

        await fs.promises.writeFile(outputPath, combinedContent, 'utf8');

        return {
            outputFile: outputFileName,
            outputPath: outputPath,
            fileCount: fileCount,
            files: files
        };
    }

    private shouldIncludeFile(fileName: string, config: FileCombinerConfig): boolean {
        const ext = path.extname(fileName).slice(1).toLowerCase();
        
        // Check if extension is included
        const isIncluded = config.includedExtensions.some(includedExt => 
            includedExt.toLowerCase() === ext
        );
        
        if (!isIncluded) {
            return false;
        }
        
        // Check if file should be excluded based on patterns
        const shouldExclude = config.excludePatterns.some(pattern => 
            fileName.toLowerCase().includes(pattern.toLowerCase())
        );
        
        return !shouldExclude;
    }

    async getMatchingFiles(rootPath: string, config: FileCombinerConfig): Promise<string[]> {
        const files: string[] = [];

        const processDirectory = async (currentPath: string, currentDepth: number): Promise<void> => {
            if (config.maxDepth >= 0 && currentDepth > config.maxDepth) {
                return;
            }

            try {
                const entries = await fs.promises.readdir(currentPath, { withFileTypes: true });
                
                for (const entry of entries) {
                    const fullPath = path.join(currentPath, entry.name);
                    
                    if (entry.isDirectory()) {
                        await processDirectory(fullPath, currentDepth + 1);
                    } else if (entry.isFile()) {
                        if (this.shouldIncludeFile(entry.name, config)) {
                            const relativePath = path.relative(rootPath, fullPath);
                            files.push(relativePath);
                        }
                    }
                }
            } catch (error) {
                console.error(`Error processing directory ${currentPath}:`, error);
            }
        };

        await processDirectory(rootPath, 0);
        return files;
    }
}